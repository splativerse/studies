// Small headless compute runner for comparing a study kernel against JS.
// argv: SPIR-V, input file, result floats, scratch words, then workgroups per pass.
#include <vulkan/vulkan.hpp>
#include <array>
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

int main(int argc, char **argv) try {
    if (argc < 6)
        throw runtime_error("Expected SPIR-V, input file, lengths and pass sizes");
    auto code = readWords(argv[1]), input = readWords(argv[2]);
    vk::ApplicationInfo app("Study comparison", 1, nullptr, 0, VK_API_VERSION_1_1);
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
    auto dev = gpu.createDeviceUnique({{}, 1, &q});
    auto queue = dev->getQueue(family, 0);
    auto props = gpu.getMemoryProperties();
    constexpr auto storage = vk::DescriptorType::eStorageBuffer;
    constexpr auto stage = vk::ShaderStageFlagBits::eCompute;
    array<vk::DeviceSize, 3> size = {input.size() * 4, stoull(argv[3]) * 4, stoull(argv[4]) * 4};
    array<vk::UniqueDeviceMemory, 3> memory;
    array<vk::UniqueBuffer, 3> buffer;
    array<vk::DescriptorBufferInfo, 3> info;
    array<vk::DescriptorSetLayoutBinding, 3> slots;
    for (unsigned i = 0; i < 3; i++) {
        if (!size[i] || size[i] > limits.maxStorageBufferRange)
            throw runtime_error("Unsupported storage buffer size");
        buffer[i] = dev->createBufferUnique({{}, size[i], vk::BufferUsageFlagBits::eStorageBuffer});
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
        else
            memset(ptr, 0, size[i]);
        dev->unmapMemory(*memory[i]);
        info[i] = vk::DescriptorBufferInfo(*buffer[i], 0, size[i]);
        slots[i] = vk::DescriptorSetLayoutBinding(i, storage, 1, stage);
    }
    auto layout = dev->createDescriptorSetLayoutUnique({{}, slots});
    vk::DescriptorPoolSize capacity(storage, 3);
    auto pool = dev->createDescriptorPoolUnique({{}, 1, capacity});
    auto set = dev->allocateDescriptorSets({*pool, *layout}).front();
    for (unsigned i = 0; i < 3; i++) {
        vk::WriteDescriptorSet write(set, i, 0, 1, storage, nullptr, &info[i]);
        dev->updateDescriptorSets(write, {});
    }
    vk::PushConstantRange range(stage, 0, 4);
    auto pipelineLayout = dev->createPipelineLayoutUnique({{}, *layout, range});
    auto shader = dev->createShaderModuleUnique({{}, code.size() * 4, code.data()});
    auto pipeline =
        dev->createComputePipelineUnique({}, {{}, {{}, stage, *shader, "main"}, *pipelineLayout}).value;
    auto commands = dev->createCommandPoolUnique({{}, family});
    auto cmd = dev->allocateCommandBuffers({*commands, vk::CommandBufferLevel::ePrimary, 1}).front();
    constexpr auto compute = vk::PipelineBindPoint::eCompute;
    cmd.begin(vk::CommandBufferBeginInfo{});
    cmd.bindPipeline(compute, *pipeline);
    cmd.bindDescriptorSets(compute, *pipelineLayout, 0, set, {});
    for (int i = 5; i < argc; i++) {
        unsigned pass = i - 5;
        auto count = stoul(argv[i]);
        if (count > limits.maxComputeWorkGroupCount[0])
            throw runtime_error("Too many workgroups");
        cmd.pushConstants(*pipelineLayout, stage, 0, 4, &pass);
        cmd.dispatch(count, 1, 1);
        auto shaderStage = vk::PipelineStageFlagBits::eComputeShader;
        vk::MemoryBarrier barrier(vk::AccessFlagBits::eShaderWrite,
                                  vk::AccessFlagBits::eShaderRead | vk::AccessFlagBits::eShaderWrite);
        cmd.pipelineBarrier(shaderStage, shaderStage, {}, barrier, {}, {});
    }
    vk::MemoryBarrier toHost(vk::AccessFlagBits::eShaderWrite, vk::AccessFlagBits::eHostRead);
    cmd.pipelineBarrier(vk::PipelineStageFlagBits::eComputeShader, vk::PipelineStageFlagBits::eHost, {},
                        toHost, {}, {});
    cmd.end();
    vk::SubmitInfo submit;
    submit.setCommandBuffers(cmd);
    queue.submit(submit);
    queue.waitIdle();
    cout.write((char *)dev->mapMemory(*memory[1], 0, size[1]), size[1]);
    dev->unmapMemory(*memory[1]);
} catch (const exception &e) {
    cerr << e.what() << '\n';
    return 1;
}
