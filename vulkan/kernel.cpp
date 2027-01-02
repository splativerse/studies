// Small headless compute runner for comparing a study kernel against JS.
// argv: --plantae, SPIR-V directory, input file, optional mesh directory
// or: SPIR-V, input file, result floats, scratch words, then workgroups per pass.
#include <vulkan/vulkan.hpp>
#include "dispatch.hpp"
#include "../plantae/vulkan/growth.hpp"
#include <filesystem>
#include <map>
#include <cmath>
#include <fstream>
#include <iostream>
#include <vector>
#include <cstring>
using namespace std;

vector<uint32_t> readWords(const char *path) {
    ifstream in(path, ios::binary | ios::ate);
    auto size = in.tellg();
    if (size <= 0 || size % 4 || size > (128 << 20))
        throw runtime_error("Invalid word buffer");
    vector<uint32_t> data(size / 4);
    if (!in.seekg(0).read((char *)data.data(), size))
        throw runtime_error("Short input");
    return data;
}

namespace plant = studies::plantae;
namespace fs = std::filesystem;
int main(int argc, char **argv) try {
    bool plants = argc >= 2 && string(argv[1]) == "--plantae";
    if (plants && argc != 4 && argc != 5)
        throw runtime_error("Expected --plantae SPIR-V-directory recipe.bin [output-directory]");
    if (!plants && argc < 6)
        throw runtime_error("Expected SPIR-V, input file, lengths and pass sizes");
    auto input = readWords(argv[plants ? 3 : 2]);
    plant::Input recipe{};
    if (plants) {
        if (input.size() * 4 != sizeof(recipe))
            throw runtime_error("Expected 800-byte Plantae input");
        memcpy(static_cast<void *>(&recipe), input.data(), sizeof(recipe));
    }
    vk::ApplicationInfo app("Study comparison", 1, nullptr, 0,
                            plants ? VK_API_VERSION_1_3 : VK_API_VERSION_1_1);
    auto instance = vk::createInstanceUnique({{}, &app});
    auto gpus = instance->enumeratePhysicalDevices();
    if (gpus.empty())
        throw runtime_error("No Vulkan device");
    auto gpu = gpus.front();
    auto limits = gpu.getProperties().limits;
    auto families = gpu.getQueueFamilyProperties();
    unsigned family = 0;
    while (family < families.size() && !(families[family].queueFlags & vk::QueueFlagBits::eCompute))
        family++;
    if (family == families.size())
        throw runtime_error("No compute queue");
    float priority = 1;
    vk::DeviceQueueCreateInfo q({}, family, 1, &priority);
    vk::DeviceCreateInfo deviceInfo({}, 1, &q);
    vk::PhysicalDeviceVulkan13Features v13;
    if (plants) {
        v13.maintenance4 = true;
        deviceInfo.pNext = &v13;
    }
    auto dev = gpu.createDeviceUnique(deviceInfo);
    auto queue = dev->getQueue(family, 0);
    auto props = gpu.getMemoryProperties();
    constexpr auto storage = vk::DescriptorType::eStorageBuffer;
    constexpr auto stage = vk::ShaderStageFlagBits::eCompute;
    const unsigned n = plants ? 7 : 3;
    vector<vk::DeviceSize> size;
    if (plants)
        size.assign(begin(plant::bufferBytes), end(plant::bufferBytes));
    else
        size = {input.size() * 4, stoull(argv[3]) * 4, stoull(argv[4]) * 4};
    vector<vk::UniqueDeviceMemory> memory(n);
    vector<vk::UniqueBuffer> buffer(n);
    vector<vk::DescriptorBufferInfo> info(n);
    vector<vk::DescriptorSetLayoutBinding> slots(n);
    for (unsigned i = 0; i < n; i++) {
        if (!size[i] || size[i] > limits.maxStorageBufferRange)
            throw runtime_error("Unsupported storage buffer size");
        buffer[i] = dev->createBufferUnique(
            {{}, size[i], vk::BufferUsageFlagBits::eStorageBuffer | vk::BufferUsageFlagBits::eTransferDst});
        auto req = dev->getBufferMemoryRequirements(*buffer[i]);
        auto flags = vk::MemoryPropertyFlagBits::eHostVisible | vk::MemoryPropertyFlagBits::eHostCoherent;
        unsigned j = 0;
        while (j < props.memoryTypeCount &&
               (!(req.memoryTypeBits & (1u << j)) || (props.memoryTypes[j].propertyFlags & flags) != flags))
            j++;
        if (j == props.memoryTypeCount)
            throw runtime_error("No coherent memory");
        memory[i] = dev->allocateMemoryUnique({req.size, j});
        dev->bindBufferMemory(*buffer[i], *memory[i], 0);
        void *ptr = dev->mapMemory(*memory[i], 0, size[i]);
        if (i == 0)
            memcpy(ptr, input.data(), size[i]);
        else if (!plants || i == 6)
            memset(ptr, 0, size[i]);
        dev->unmapMemory(*memory[i]);
        info[i] = vk::DescriptorBufferInfo(*buffer[i], 0, size[i]);
        slots[i] = vk::DescriptorSetLayoutBinding(plants ? plant::bindings[i] : i, storage, 1, stage);
    }
    auto layout = dev->createDescriptorSetLayoutUnique({{}, slots});
    vk::DescriptorPoolSize capacity(storage, n);
    auto pool = dev->createDescriptorPoolUnique({{}, 1, capacity});
    auto set = dev->allocateDescriptorSets({*pool, *layout}).front();
    for (unsigned i = 0; i < n; i++) {
        vk::WriteDescriptorSet write(set, slots[i].binding, 0, 1, storage, nullptr, &info[i]);
        dev->updateDescriptorSets(write, {});
    }
    vk::PushConstantRange range(stage, 0, plants ? 8 : 4);
    auto pipelineLayout = dev->createPipelineLayoutUnique({{}, *layout, range});
    map<string, vk::UniquePipeline> pipelines;
    auto lookup = [&](const char *stem) -> VkPipeline {
        auto &pipeline = pipelines[stem];
        if (!pipeline) {
            auto path = plants ? fs::path(argv[2]) / (string(stem) + ".comp.spv") : fs::path(argv[1]);
            auto code = readWords(path.string().c_str());
            auto shader = dev->createShaderModuleUnique({{}, code.size() * 4, code.data()});
            pipeline =
                dev->createComputePipelineUnique({}, {{}, {{}, stage, *shader, "main"}, *pipelineLayout})
                    .value;
        }
        return *pipeline;
    };
    auto commands = dev->createCommandPoolUnique({{}, family});
    auto cmd = dev->allocateCommandBuffers({*commands, vk::CommandBufferLevel::ePrimary, 1}).front();
    auto submit = [&]() {
        vk::MemoryBarrier toHost(vk::AccessFlagBits::eShaderWrite, vk::AccessFlagBits::eHostRead);
        cmd.pipelineBarrier(vk::PipelineStageFlagBits::eComputeShader, vk::PipelineStageFlagBits::eHost, {},
                            toHost, {}, {});
        cmd.end();
        vk::SubmitInfo submit;
        submit.setCommandBuffers(cmd);
        queue.submit(submit);
        queue.waitIdle();
    };
    cmd.begin(vk::CommandBufferBeginInfo{});
    if (!plants) {
        vector<uint32_t> groups;
        for (int i = 5; i < argc; i++) {
            auto count = stoul(argv[i]);
            if (count > limits.maxComputeWorkGroupCount[0])
                throw runtime_error("Too many workgroups");
            groups.push_back(count);
        }
        studies::recordKernel(cmd, *pipelineLayout, set, lookup("main"), groups.data(), groups.size());
        submit();
        cout.write((char *)dev->mapMemory(*memory[1], 0, size[1]), size[1]);
        dev->unmapMemory(*memory[1]);
        return 0;
    }
    plant::recordGrowth(cmd, *pipelineLayout, set, *buffer[1], *buffer[3], recipe, lookup);
    submit();
    plant::Header h;
    memcpy(&h, dev->mapMemory(*memory[1], 0, sizeof(h)), sizeof(h));
    dev->unmapMemory(*memory[1]);
    if (h.stats.x)
        throw runtime_error("Plant growth flags " + to_string(h.stats.x));
    const bool save = argc == 5;
    if (save) {
        fs::create_directories(argv[4]);
        if (!fs::is_empty(argv[4]))
            throw runtime_error("Use an empty mesh directory");
    }
    auto dump = [&](string name, const void *data, size_t length) {
        ofstream file(fs::path(argv[4]) / name, ios::binary);
        if (!file.write(static_cast<const char *>(data), length))
            throw runtime_error("Cannot write " + name);
    };
    uint32_t poseCount = 0;
    auto *poses = static_cast<const plant::vec4 *>(dev->mapMemory(*memory[6], 0, size[6]));
    if (plant::sharedPoses(recipe)) {
        for (int f = 0; f < plant::FOUNDERS; f++) {
            uint32_t count = h.copies[f].x;
            if (!count || count > plant::POSES)
                throw runtime_error("Invalid pose count");
            poseCount += count;
            for (uint32_t i = 0; i < count; i++)
                for (int k = 0; k < 3; k++)
                    if (!isfinite(poses[f * plant::POSES + i][k]))
                        throw runtime_error("Invalid pose");
        }
        if (poseCount != h.stats.y)
            throw runtime_error("Inconsistent shared stand");
    }
    if (save) {
        dump("header.bin", &h, sizeof(h));
        dump("poses.bin", poses, size[6]);
    }
    dev->unmapMemory(*memory[6]);
    unsigned kinds = 0;
    uint64_t total = 0, blades = 0;
    for (uint32_t bin = 0; bin < plant::DRAWS; bin++) {
        const auto draw = h.draw[bin];
        if (!draw.y)
            continue;
        const uint32_t poses = h.copies[bin / plant::KINDS].x;
        if (!poses || draw.y % poses || !draw.x || draw.x % 3)
            throw runtime_error("Invalid draw bin");
        const uint64_t vertices = uint64_t(draw.y / poses) * draw.x;
        if (bin % plant::KINDS == plant::BLADE)
            blades += draw.y / poses;
        if (vertices > UINT32_MAX)
            throw runtime_error("Excessive bin vertex count");
        kinds |= 1u << (bin % plant::KINDS);
        const uint64_t wanted = save ? vertices : draw.x;
        const uint32_t capacity = uint32_t(size[4] / sizeof(plant::Vertex) / 3) * 3;
        for (uint32_t first = 0; first < wanted;) {
            uint32_t count = min<uint64_t>(capacity, wanted - first);
            dev->resetCommandPool(*commands);
            cmd.begin(vk::CommandBufferBeginInfo{});
            plant::recordExpansion(cmd, *pipelineLayout, set, lookup("expand"), bin, first, count);
            submit();
            auto bytes = count * sizeof(plant::Vertex);
            auto *v = static_cast<const plant::Vertex *>(dev->mapMemory(*memory[4], 0, bytes));
            for (uint32_t j = 0; j < count; j++) {
                for (auto a : {v[j].positionMargin, v[j].normal, v[j].linearRGB})
                    for (int k = 0; k < 4; k++)
                        if (!isfinite(a[k]))
                            throw runtime_error("Non-finite expanded vertex");
                if (v[j].linearRGB.w != 1)
                    throw runtime_error("Missing expanded vertex");
            }
            if (save)
                dump(to_string(bin) + "-" + to_string(first) + ".bin", v, bytes);
            dev->unmapMemory(*memory[4]);
            first += count;
        }
        total += wanted;
    }
    if (!total)
        throw runtime_error("Empty plant");
    cout << "{\"kinds\":" << kinds << ",\"checkedVertices\":" << total << ",\"bladeRecords\":" << blades
         << ",\"poseRecords\":" << poseCount << ",\"plants\":" << h.stats.y << ",\"axes\":" << h.stats.z
         << ",\"pending\":" << h.crown[0].z
         << ",\"organs\":" << h.stats.w << ",\"live\":" << h.leaves.x << ",\"shed\":" << h.leaves.y << "}\n";
} catch (const exception &e) {
    cerr << e.what() << '\n';
    return 1;
}
