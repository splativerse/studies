// Headless Vulkan 1.3 comparison runner. No vertex buffers or CPU model.
#include <vulkan/vulkan.h>
#include <glm/glm.hpp>
#include <png.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <stdexcept>
#include <vector>

using namespace glm;
using namespace std;
#include "layout.h"
static_assert(sizeof(Input) == 800 && sizeof(Record) == 64 && sizeof(Job) == 64);
static_assert(sizeof(Header) == DRAWS * 16 + GROUPS * 16 + 3 * FOUNDERS * 16 + 16 * 5 + 9 * 32 + 64 +
                                    32 * (FOUNDERS + POSES - 1));
void check(VkResult r) {
    if (r != VK_SUCCESS)
        throw runtime_error("Vulkan error " + to_string(r));
}

struct Buffer {
    VkBuffer handle;
    VkDeviceMemory memory;
    void *mapped;
};
struct Image {
    VkImage handle;
    VkDeviceMemory memory;
    VkImageView view;
    VkImageAspectFlags aspect;
};
struct Renderer {
    VkInstance instance;
    VkPhysicalDevice gpu;
    VkPhysicalDeviceProperties info;
    VkDevice device;
    VkQueue queue;
    VkCommandPool pool;
    VkCommandBuffer cmd;
    VkDescriptorSetLayout setLayout;
    VkDescriptorPool descriptors;
    VkDescriptorSet set;
    VkPipelineLayout layout;
    VkSampler sampler;
    VkQueryPool queries;
    map<string, VkPipeline> pipelines;
    vector<Buffer> buffers;
    vector<Image> images;
    Buffer input, state, pixels;
    Image shadow, color, depth;
    const VkFormat rgba = VK_FORMAT_R8G8B8A8_SRGB, z = VK_FORMAT_D32_SFLOAT;
    uint32_t width, family = 0;
    filesystem::path root;

    VkDeviceMemory allocate(VkMemoryRequirements req, VkMemoryPropertyFlags flags) {
        VkPhysicalDeviceMemoryProperties props;
        vkGetPhysicalDeviceMemoryProperties(gpu, &props);
        for (uint32_t i = 0; i < props.memoryTypeCount; i++) {
            if ((req.memoryTypeBits & (1u << i)) && (props.memoryTypes[i].propertyFlags & flags) == flags) {
                VkMemoryAllocateInfo a{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO};
                a.allocationSize = req.size;
                a.memoryTypeIndex = i;
                VkDeviceMemory mem;
                check(vkAllocateMemory(device, &a, nullptr, &mem));
                return mem;
            }
        }
        throw runtime_error("No suitable memory type");
    }
    Buffer buffer(size_t size, bool host = false) {
        VkBufferCreateInfo b{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO};
        b.size = size;
        b.usage = VK_BUFFER_USAGE_STORAGE_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT |
                  VK_BUFFER_USAGE_INDIRECT_BUFFER_BIT;
        Buffer v{};
        check(vkCreateBuffer(device, &b, nullptr, &v.handle));
        VkMemoryRequirements req;
        vkGetBufferMemoryRequirements(device, v.handle, &req);
        v.memory =
            allocate(req, host ? VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT
                               : VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT);
        check(vkBindBufferMemory(device, v.handle, v.memory, 0));
        if (host)
            check(vkMapMemory(device, v.memory, 0, size, 0, &v.mapped));
        buffers.push_back(v);
        return v;
    }
    Image image(uint32_t size, VkFormat format, VkImageUsageFlags usage) {
        VkImageCreateInfo a{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO};
        a.imageType = VK_IMAGE_TYPE_2D;
        a.format = format;
        a.extent = {size, size, 1};
        a.mipLevels = a.arrayLayers = 1;
        a.samples = VK_SAMPLE_COUNT_1_BIT;
        a.usage = usage;
        Image v{};
        check(vkCreateImage(device, &a, nullptr, &v.handle));
        VkMemoryRequirements r;
        vkGetImageMemoryRequirements(device, v.handle, &r);
        v.memory = allocate(r, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT);
        check(vkBindImageMemory(device, v.handle, v.memory, 0));
        VkImageViewCreateInfo view{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
        view.viewType = VK_IMAGE_VIEW_TYPE_2D;
        view.format = format;
        view.image = v.handle;
        v.aspect = format == z ? VK_IMAGE_ASPECT_DEPTH_BIT : VK_IMAGE_ASPECT_COLOR_BIT;
        view.subresourceRange = {v.aspect, 0, 1, 0, 1};
        check(vkCreateImageView(device, &view, nullptr, &v.view));
        images.push_back(v);
        return v;
    }
    Renderer(uint32_t size, filesystem::path dir) : width(size * 2), root(dir) {
        VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
        app.apiVersion = VK_API_VERSION_1_3;
        VkInstanceCreateInfo ci{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
        ci.pApplicationInfo = &app;
        check(vkCreateInstance(&ci, nullptr, &instance));
        uint32_t n = 0;
        check(vkEnumeratePhysicalDevices(instance, &n, nullptr));
        if (!n)
            throw runtime_error("No Vulkan device");
        vector<VkPhysicalDevice> devices(n);
        check(vkEnumeratePhysicalDevices(instance, &n, devices.data()));
        gpu = devices.front();
        vkGetPhysicalDeviceProperties(gpu, &info);
        vkGetPhysicalDeviceQueueFamilyProperties(gpu, &n, nullptr);
        vector<VkQueueFamilyProperties> families(n);
        vkGetPhysicalDeviceQueueFamilyProperties(gpu, &n, families.data());
        const uint32_t flags = VK_QUEUE_GRAPHICS_BIT | VK_QUEUE_COMPUTE_BIT;
        while (family < n &&
               ((families[family].queueFlags & flags) != flags || !families[family].timestampValidBits))
            family++;
        if (family == n || info.apiVersion < VK_API_VERSION_1_3 ||
            info.limits.maxPerStageDescriptorStorageBuffers < 7)
            throw runtime_error("Need Vulkan 1.3 graphics, compute, timestamps and seven storage buffers");
        float priority = 1;
        VkDeviceQueueCreateInfo qc{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
        qc.queueFamilyIndex = family;
        qc.queueCount = 1;
        qc.pQueuePriorities = &priority;
        VkPhysicalDeviceVulkan13Features features{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES};
        features.shaderDemoteToHelperInvocation = features.dynamicRendering = features.maintenance4 = VK_TRUE;
        VkDeviceCreateInfo dc{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
        dc.pNext = &features;
        dc.queueCreateInfoCount = 1;
        dc.pQueueCreateInfos = &qc;
        check(vkCreateDevice(gpu, &dc, nullptr, &device));
        vkGetDeviceQueue(device, family, 0, &queue);
        VkCommandPoolCreateInfo pc{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
        pc.queueFamilyIndex = family;
        check(vkCreateCommandPool(device, &pc, nullptr, &pool));
        VkCommandBufferAllocateInfo ca{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
        ca.commandPool = pool;
        ca.commandBufferCount = 1;
        check(vkAllocateCommandBuffers(device, &ca, &cmd));
        VkQueryPoolCreateInfo q{VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO};
        q.queryType = VK_QUERY_TYPE_TIMESTAMP;
        q.queryCount = 3;
        check(vkCreateQueryPool(device, &q, nullptr, &queries));
        input = buffer(sizeof(Input), true);
        state = buffer(sizeof(Header), true);
        buffer(sizeof(Plant) * (FOUNDERS + POSES - 1), true);
        buffer(sizeof(Job) * JOBS * 4 + 4 * (MASK_WORDS + FOUNDERS * BUDS));
        buffer(sizeof(vec4) * 2 * JOBS * NODES);
        buffer(sizeof(Record) * RECORDS);
        buffer(sizeof(vec4) * FOUNDERS * POSES);
        pixels = buffer(width * width * 4, true);
        color = image(width, rgba, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT);
        depth = image(width, z, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT);
        shadow = image(2048, z, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT);
        bindings();
    }
    void bindings() {
        VkSamplerCreateInfo sc{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
        sc.minFilter = sc.magFilter = VK_FILTER_LINEAR;
        sc.addressModeU = sc.addressModeV = sc.addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
        sc.compareEnable = VK_TRUE;
        sc.compareOp = VK_COMPARE_OP_LESS_OR_EQUAL;
        check(vkCreateSampler(device, &sc, nullptr, &sampler));
        VkDescriptorSetLayoutBinding slots[8]{};
        for (uint32_t i = 0; i < 8; i++)
            slots[i] = {
                i, i == 6 ? VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER : VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 1,
                VK_SHADER_STAGE_ALL, nullptr};
        VkDescriptorSetLayoutCreateInfo lc{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO};
        lc.bindingCount = 8;
        lc.pBindings = slots;
        check(vkCreateDescriptorSetLayout(device, &lc, nullptr, &setLayout));
        VkDescriptorPoolSize sizes[] = {{VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 7},
                                        {VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1}};
        VkDescriptorPoolCreateInfo pc{VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO};
        pc.maxSets = 1;
        pc.poolSizeCount = 2;
        pc.pPoolSizes = sizes;
        check(vkCreateDescriptorPool(device, &pc, nullptr, &descriptors));
        VkDescriptorSetAllocateInfo sa{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO};
        sa.descriptorPool = descriptors;
        sa.descriptorSetCount = 1;
        sa.pSetLayouts = &setLayout;
        check(vkAllocateDescriptorSets(device, &sa, &set));
        for (uint32_t i = 0; i < 8; i++) {
            VkDescriptorBufferInfo b{buffers[i == 7 ? 6 : i].handle, 0, VK_WHOLE_SIZE};
            VkDescriptorImageInfo im{sampler, shadow.view, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL};
            VkWriteDescriptorSet w{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
            w.dstSet = set;
            w.dstBinding = i;
            w.descriptorType = slots[i].descriptorType;
            w.descriptorCount = 1;
            w.pBufferInfo = &b;
            w.pImageInfo = &im;
            vkUpdateDescriptorSets(device, 1, &w, 0, nullptr);
        }
        VkPushConstantRange constants{VK_SHADER_STAGE_ALL, 0, 8};
        VkPipelineLayoutCreateInfo pl{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
        pl.setLayoutCount = 1;
        pl.pSetLayouts = &setLayout;
        pl.pushConstantRangeCount = 1;
        pl.pPushConstantRanges = &constants;
        check(vkCreatePipelineLayout(device, &pl, nullptr, &layout));
    }
    VkPipelineShaderStageCreateInfo stage(string name, VkShaderStageFlagBits type) {
        ifstream in(root / (name + ".spv"), ios::binary | ios::ate);
        if (!in)
            throw runtime_error("Missing shader " + name);
        size_t size = in.tellg();
        vector<uint32_t> code(size / 4);
        if (size % 4 || !in.seekg(0).read((char *)code.data(), size))
            throw runtime_error("Invalid SPIR-V");
        VkShaderModuleCreateInfo c{VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO};
        c.codeSize = size;
        c.pCode = code.data();
        VkPipelineShaderStageCreateInfo s{VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO};
        s.stage = type;
        s.pName = "main";
        check(vkCreateShaderModule(device, &c, nullptr, &s.module));
        return s;
    }
    VkPipeline graphics(bool light) {
        VkPipelineShaderStageCreateInfo shaders[] = {
            stage("plant.vert", VK_SHADER_STAGE_VERTEX_BIT),
            stage(light ? "shadow.frag" : "plant.frag", VK_SHADER_STAGE_FRAGMENT_BIT)};
        VkPipelineVertexInputStateCreateInfo vertices{
            VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
        VkPipelineInputAssemblyStateCreateInfo assembly{
            VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO};
        assembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
        uint32_t size = light ? 2048 : width;
        VkViewport vp{0, 0, float(size), float(size), 0, 1};
        VkRect2D area{{0, 0}, {size, size}};
        VkPipelineViewportStateCreateInfo view{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO};
        view.viewportCount = view.scissorCount = 1;
        view.pViewports = &vp;
        view.pScissors = &area;
        VkPipelineRasterizationStateCreateInfo raster{
            VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO};
        raster.lineWidth = 1;
        VkPipelineMultisampleStateCreateInfo samples{
            VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO};
        samples.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;
        VkPipelineDepthStencilStateCreateInfo test{
            VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO};
        test.depthTestEnable = test.depthWriteEnable = VK_TRUE;
        test.depthCompareOp = VK_COMPARE_OP_LESS;
        VkPipelineColorBlendAttachmentState attachment{};
        attachment.colorWriteMask = 15;
        VkPipelineColorBlendStateCreateInfo blend{VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO};
        blend.attachmentCount = light ? 0 : 1;
        blend.pAttachments = &attachment;
        VkPipelineRenderingCreateInfo render{VK_STRUCTURE_TYPE_PIPELINE_RENDERING_CREATE_INFO};
        render.depthAttachmentFormat = z;
        render.colorAttachmentCount = blend.attachmentCount;
        render.pColorAttachmentFormats = &rgba;
        VkGraphicsPipelineCreateInfo a{VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO};
        a.pNext = &render;
        a.layout = layout;
        a.stageCount = 2;
        a.pStages = shaders;
        a.pVertexInputState = &vertices;
        a.pInputAssemblyState = &assembly;
        a.pViewportState = &view;
        a.pRasterizationState = &raster;
        a.pMultisampleState = &samples;
        a.pDepthStencilState = &test;
        a.pColorBlendState = &blend;
        VkPipeline pipe;
        check(vkCreateGraphicsPipelines(device, VK_NULL_HANDLE, 1, &a, nullptr, &pipe));
        for (auto s : shaders)
            vkDestroyShaderModule(device, s.module, nullptr);
        return pipe;
    }
    void barrier() {
        VkMemoryBarrier b{VK_STRUCTURE_TYPE_MEMORY_BARRIER};
        b.srcAccessMask = VK_ACCESS_MEMORY_WRITE_BIT;
        b.dstAccessMask = VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT;
        vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, 0,
                             1, &b, 0, nullptr, 0, nullptr);
    }
    void transition(Image im, VkImageLayout before, VkImageLayout after) {
        VkImageMemoryBarrier b{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
        b.oldLayout = before;
        b.newLayout = after;
        b.image = im.handle;
        b.srcQueueFamilyIndex = b.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
        b.subresourceRange = {im.aspect, 0, 1, 0, 1};
        b.srcAccessMask = before == VK_IMAGE_LAYOUT_UNDEFINED ? 0 : VK_ACCESS_MEMORY_WRITE_BIT;
        b.dstAccessMask = VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT;
        vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, 0,
                             0, nullptr, 0, nullptr, 1, &b);
    }
    void constants(uint32_t step, bool pilot) {
        uint32_t push[] = {step, pilot};
        vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_ALL, 0, sizeof(push), push);
    }
    void dispatch(string name, uint32_t count, uint32_t step = 0, bool pilot = false) {
        if (!pipelines.count(name)) {
            VkComputePipelineCreateInfo a{VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO};
            a.stage = stage(name + ".comp", VK_SHADER_STAGE_COMPUTE_BIT);
            a.layout = layout;
            check(vkCreateComputePipelines(device, VK_NULL_HANDLE, 1, &a, nullptr, &pipelines[name]));
            vkDestroyShaderModule(device, a.stage.module, nullptr);
        }
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, pipelines[name]);
        constants(step, pilot);
        vkCmdDispatch(cmd, (count + 63) / 64, 1, 1);
        barrier();
    }
    void grow(const Input &p, bool pilot) {
        int n = p.options.y ? 9 : 1;
        bool grass = n > 1 && !pilot && p.genes.z == 0 && p.tissue.x <= .25 && p.tissue.y > 0 &&
                     p.tissue.y <= .3 && p.tissue.z == 0 && p.tissue.w == 0 && p.form.x <= 2 &&
                     p.world.y < 80;
        bool share = grass && p.run.x == 0;
        if (share)
            dispatch("roots", 793, 1);
        dispatch("roots", grass && !share ? 793 : n, 0, pilot);
        if (p.form.x == 4 || p.form.x == 5)
            dispatch("lichen", n * (p.form.x == 5 ? 166 : 80) * 80, 0, pilot);
        else if (p.form.x >= 6)
            dispatch("forms", 144 * n, 0, pilot);
        else
            for (int order = 0; order < 4; order++) {
                dispatch("grow", JOBS, order, pilot);
                if (order == 0 && (p.tissue.w == 11 || p.tissue.w == 18))
                    dispatch("palm", 80 * 9 * 32, 0, pilot);
            }
    }
    void draw(bool light) {
        auto target = light ? shadow : depth;
        transition(target, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL);
        if (!light)
            transition(color, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL);
        VkRenderingAttachmentInfo depthInfo{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
        depthInfo.imageView = target.view;
        depthInfo.imageLayout = VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL;
        depthInfo.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
        depthInfo.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
        depthInfo.clearValue.depthStencil = {1, 0};
        VkRenderingAttachmentInfo colorInfo{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
        colorInfo.imageView = color.view;
        colorInfo.imageLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
        colorInfo.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
        colorInfo.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
        colorInfo.clearValue.color = {{.89f, .88f, .82f, 1.f}};
        VkRenderingInfo ri{VK_STRUCTURE_TYPE_RENDERING_INFO};
        uint32_t size = light ? 2048 : width;
        ri.renderArea.extent = {size, size};
        ri.layerCount = 1;
        ri.colorAttachmentCount = light ? 0 : 1;
        ri.pColorAttachments = &colorInfo;
        ri.pDepthAttachment = &depthInfo;
        vkCmdBeginRendering(cmd, &ri);
        string name = light ? "light" : "color";
        pipelines[name] = graphics(light);
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipelines[name]);
        for (int i = 0; i < DRAWS; i++) {
            constants(i, light);
            vkCmdDrawIndirect(cmd, state.handle, i * sizeof(VkDrawIndirectCommand), 1,
                              sizeof(VkDrawIndirectCommand));
        }
        vkCmdEndRendering(cmd);
        if (light)
            transition(shadow, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL,
                       VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL);
    }
    void record(const Input &p) {
        memcpy(input.mapped, &p, sizeof(p));
        VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
        check(vkBeginCommandBuffer(cmd, &begin));
        vkCmdResetQueryPool(cmd, queries, 0, 3);
        vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, queries, 0);
        Header initial{};
        uint32_t vertices[] = {48, 144, 96, 0, 756, 6};
        for (int i = 0; i < DRAWS; i++)
            initial.draw[i].x = vertices[i % KINDS];
        for (auto &copy : initial.copies)
            copy.x = 1;
        for (int i = 0; i < FOUNDERS + POSES - 1; i++) {
            initial.boxes[2 * i] = ivec4(INT32_MAX);
            initial.boxes[2 * i + 1] = ivec4(INT32_MIN);
        }
        initial.bounds = {INT32_MAX, INT32_MAX, INT32_MIN, INT32_MIN};
        initial.depth = {INT32_MAX, INT32_MIN, INT32_MAX, INT32_MIN};
        vkCmdUpdateBuffer(cmd, state.handle, 0, sizeof(initial), &initial);
        barrier();
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &set, 0, nullptr);
        dispatch("environment", 9);
        if (p.options.y) {
            grow(p, true);
            dispatch("environment", 9, 3);
            dispatch("environment", 9, 1);
            dispatch("environment", 9, 2);
            vkCmdUpdateBuffer(cmd, state.handle, 0, offsetof(Header, resources), &initial);
            barrier();
        }
        bool buds = p.form.y != 0 && p.form.x < 4 && p.genes.z > 0;
        if (buds) {
            vkCmdFillBuffer(cmd, buffers[3].handle, 0, MASK_WORDS * 4, 0);
            barrier();
        }
        grow(p, false);
        if (buds)
            dispatch("buds", 56 * 9);
        if (p.options.w && p.form.x != 4 && p.form.x != 5)
            dispatch("litter", 3);
        if (p.options.y)
            dispatch("bounds", 793);
        dispatch("finish", 64);
        vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT, queries, 1);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &set, 0, nullptr);
        draw(true);
        draw(false);
        vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT, queries, 2);
        transition(color, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL);
        VkBufferImageCopy region{};
        region.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1};
        region.imageExtent = {width, width, 1};
        vkCmdCopyImageToBuffer(cmd, color.handle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, pixels.handle, 1,
                               &region);
        check(vkEndCommandBuffer(cmd));
    }
    void run(int count, const char *output) {
        vector<double> growth, render, total;
        for (int i = count > 1 ? -3 : 0; i < count; i++) {
            VkSubmitInfo submit{VK_STRUCTURE_TYPE_SUBMIT_INFO};
            submit.commandBufferCount = 1;
            submit.pCommandBuffers = &cmd;
            check(vkQueueSubmit(queue, 1, &submit, VK_NULL_HANDLE));
            check(vkQueueWaitIdle(queue));
            uint64_t t[3];
            check(vkGetQueryPoolResults(device, queries, 0, 3, sizeof(t), t, 8,
                                        VK_QUERY_RESULT_64_BIT | VK_QUERY_RESULT_WAIT_BIT));
            auto &h = *static_cast<Header *>(state.mapped);
            if (h.stats.x)
                throw runtime_error("GPU overflow or nonfinite geometry, flags " + to_string(h.stats.x));
            if (h.bounds.x == INT32_MAX)
                throw runtime_error("No visible geometry");
            if (i < 0)
                continue;
            double scale = info.limits.timestampPeriod / 1e6;
            growth.push_back((t[1] - t[0]) * scale);
            render.push_back((t[2] - t[1]) * scale);
            total.push_back((t[2] - t[0]) * scale);
        }
        auto median = [](vector<double> &v) {
            sort(v.begin(), v.end());
            return (v[v.size() / 2] + v[(v.size() - 1) / 2]) * .5;
        };
        auto &h = *static_cast<Header *>(state.mapped);
        auto *plants = (Plant *)buffers[2].mapped;
        auto coord = [](int i) { return intBitsToFloat(i ^ ((i >> 31) & 0x7fffffff)); };
        uint64_t vertices = 0, records = 0, blades = 0, drawn = 0, poses = 0;
        for (int i = 0; i < DRAWS; i++) {
            uint64_t n = h.draw[i].y / h.copies[i / KINDS].x;
            vertices += uint64_t(h.draw[i].x) * h.draw[i].y;
            records += n;
            if (i % KINDS == BLADE) {
                blades += n;
                drawn += h.draw[i].y;
            }
        }
        for (auto copy : h.copies)
            poses += copy.x - 1;
        auto &p = *static_cast<Input *>(input.mapped);
        cout << "{\"gpu\":\"" << info.deviceName << "\",\"seed\":" << p.options.x
             << ",\"plants\":" << h.stats.y << ",\"axes\":" << h.stats.z << ",\"organs\":" << h.stats.w
             << ",\"live\":" << h.leaves.x << ",\"shed\":" << h.leaves.y << ",\"reachM\":" << plants[0].size.x
             << ",\"heightM\":" << coord(h.depth.w) - coord(h.depth.z) << ",\"viewM\":"
             << (p.plot.w ? p.plot.w
                          : 1.12 * std::max(coord(h.bounds.z) - coord(h.bounds.x),
                                            coord(h.bounds.w) - coord(h.bounds.y)))
             << ",\"records\":" << records << ",\"bladeRecords\":" << blades << ",\"drawnBlades\":" << drawn
             << ",\"poseRecords\":" << (poses ? poses + 9 : 0) << ",\"verticesPerPass\":" << vertices
             << ",\"samples\":" << count << ",\"growMs\":" << median(growth)
             << ",\"drawMs\":" << median(render) << ",\"totalMs\":" << median(total);
        if (p.options.w) {
            cout << ",\"poolsM3\":[";
            for (int k = 0; k < 3; k++) {
                auto v = h.pools[k];
                if (k)
                    cout << ",";
                cout << "{\"annual\":" << v.x << ",\"initial\":" << v.y << ",\"surface\":" << v.z
                     << ",\"buried\":" << v.w << ",\"decayed\":" << h.decayed[k] << "}";
            }
            cout << "]";
        }
        cout << "}\n";
        save(output);
    }
    void save(const char *file) {
        auto *data = static_cast<uint8_t *>(pixels.mapped);
        vector<uint8_t> rgb(width * width * 3 / 4);
        size_t j = 0;
        for (uint32_t y = 0; y < width; y += 2)
            for (uint32_t x = 0; x < width; x += 2) {
                for (int c = 0; c < 3; c++) {
                    auto v = &data[(y * width + x) * 4 + c];
                    rgb[j++] = (v[0] + v[4] + v[4 * width] + v[4 * width + 4] + 2) / 4;
                }
            }
        png_image png{};
        png.version = PNG_IMAGE_VERSION;
        png.width = png.height = width / 2;
        png.format = PNG_FORMAT_RGB;
        if (!png_image_write_to_file(&png, file, 0, rgb.data(), 0, nullptr))
            throw runtime_error(png.message);
    }
    ~Renderer() {
        for (auto [name, pipe] : pipelines)
            vkDestroyPipeline(device, pipe, nullptr);
        vkDestroyQueryPool(device, queries, nullptr);
        vkDestroyCommandPool(device, pool, nullptr);
        vkDestroyPipelineLayout(device, layout, nullptr);
        vkDestroyDescriptorPool(device, descriptors, nullptr);
        vkDestroyDescriptorSetLayout(device, setLayout, nullptr);
        vkDestroySampler(device, sampler, nullptr);
        for (auto v : images) {
            vkDestroyImageView(device, v.view, nullptr);
            vkDestroyImage(device, v.handle, nullptr);
            vkFreeMemory(device, v.memory, nullptr);
        }
        for (auto b : buffers) {
            if (b.mapped)
                vkUnmapMemory(device, b.memory);
            vkDestroyBuffer(device, b.handle, nullptr);
            vkFreeMemory(device, b.memory, nullptr);
        }
        vkDestroyDevice(device, nullptr);
        vkDestroyInstance(instance, nullptr);
    }
};
int main(int argc, char **argv) try {
    Input p;
    if (argc != 4 || !cin.read((char *)&p, sizeof(p)))
        throw runtime_error("Run via node study.mjs");
    int size = stoi(argv[2]), count = stoi(argv[3]);
    if (size < 64 || size > 2048 || count < 1 || count > 100)
        throw runtime_error("Invalid dimensions");
    Renderer r(size, filesystem::absolute(argv[0]).parent_path());
    r.record(p);
    r.run(count, argv[1]);
} catch (const exception &e) {
    cerr << e.what() << '\n';
    return 1;
}
