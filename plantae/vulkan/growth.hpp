#pragma once
// Record the growth passes into a command buffer owned by the caller.
// No device creation, image, camera, submission, synchronization with the CPU or shader loader.
#include <vulkan/vulkan.h>
#include <glm/glm.hpp>
#include <cstddef>
#include <cstdint>

namespace studies::plantae {
using glm::ivec4;
using glm::uvec4;
using glm::vec4;
#include "layout.h"
static_assert(sizeof(Input) == 800 && sizeof(Record) == 64 && sizeof(Job) == 64);
static_assert(sizeof(Header) == DRAWS * 16 + GROUPS * 16 + 3 * FOUNDERS * 16 + 16 * 5 + 9 * 32 + 64 +
                                    32 * (FOUNDERS + POSES - 1));

inline constexpr uint32_t bindings[] = {0, 1, 2, 3, 4, 5, 7};
inline constexpr VkDeviceSize bufferBytes[] = {sizeof(Input),
                                               sizeof(Header),
                                               sizeof(Plant) * (FOUNDERS + POSES - 1),
                                               sizeof(Job) * JOBS * 4 + 4 * (MASK_WORDS + FOUNDERS * BUDS),
                                               sizeof(vec4) * 2 * JOBS * NODES,
                                               sizeof(Record) * RECORDS,
                                               sizeof(vec4) * FOUNDERS * POSES};
struct Vertex {
    vec4 positionMargin, normal, linearRGB;
};
static_assert(sizeof(Vertex) == 48);
inline void dependency(VkCommandBuffer cmd) {
    VkMemoryBarrier b{};
    b.sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER;
    b.srcAccessMask = VK_ACCESS_MEMORY_WRITE_BIT;
    b.dstAccessMask = VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT;
    vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, 0, 1,
                         &b, 0, nullptr, 0, nullptr);
}

inline bool grassStand(const Input &p) {
    return p.options.y && p.genes.z == 0 && p.tissue.x <= .25 && p.tissue.y > 0 && p.tissue.y <= .3f &&
           p.tissue.z == 0 && p.tissue.w == 0 && p.form.x <= 2 && p.world.y < 80;
}
inline bool sharedPoses(const Input &p) { return grassStand(p) && p.run.x == 0; }

// Lookup returns an existing compute pipeline for a shader stem such as "grow".
// The descriptor ranges for header and work start at byte zero.
template <class Lookup>
inline void recordGrowth(VkCommandBuffer cmd, VkPipelineLayout layout, VkDescriptorSet set, VkBuffer header,
                         VkBuffer work, const Input &p, Lookup lookup,
                         VkShaderStageFlags stages = VK_SHADER_STAGE_COMPUTE_BIT) {
    auto dispatch = [&](const char *name, uint32_t count, uint32_t step = 0, bool pilot = false) {
        uint32_t push[] = {step, pilot};
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, lookup(name));
        vkCmdPushConstants(cmd, layout, stages, 0, sizeof(push), push);
        vkCmdDispatch(cmd, (count + 63) / 64, 1, 1);
        dependency(cmd);
    };
    auto grow = [&](bool pilot) {
        int n = p.options.y ? 9 : 1;
        bool grass = !pilot && grassStand(p);
        bool share = !pilot && sharedPoses(p);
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
    };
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
    vkCmdUpdateBuffer(cmd, header, 0, sizeof(initial), &initial);
    dependency(cmd);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &set, 0, nullptr);
    dispatch("environment", 9);
    if (p.options.y) {
        grow(true);
        dispatch("environment", 9, 3);
        dispatch("environment", 9, 1);
        dispatch("environment", 9, 2);
        vkCmdUpdateBuffer(cmd, header, 0, offsetof(Header, resources), &initial);
        dependency(cmd);
    }
    bool buds = p.form.y != 0 && p.form.x < 4 && p.genes.z > 0;
    if (buds) {
        vkCmdFillBuffer(cmd, work, 0, MASK_WORDS * 4, 0);
        dependency(cmd);
    }
    grow(false);
    if (buds)
        dispatch("buds", 56 * 9);
    if (p.options.w && p.form.x != 4 && p.form.x != 5)
        dispatch("litter", 3);
    if (p.options.y)
        dispatch("bounds", 793);
    dispatch("finish", 64);
}

// One bin at a time, no repeated poses. Limit the output range in binding 4
// to the available vertex capacity. Only the requested prefix is valid.
inline void recordExpansion(VkCommandBuffer cmd, VkPipelineLayout layout, VkDescriptorSet set,
                            VkPipeline expand, uint32_t bin, uint32_t first, uint32_t count) {
    uint32_t push[] = {bin, first};
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &set, 0, nullptr);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, expand);
    vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_COMPUTE_BIT, 0, sizeof(push), push);
    vkCmdDispatch(cmd, (count + 63) / 64, 1, 1);
    dependency(cmd);
}
} // namespace studies::plantae
