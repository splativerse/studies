#pragma once
#include <vulkan/vulkan.h>
#include <cstdint>

namespace studies {
// The caller uploads the input, creates descriptors and owns command submission.
// Use a fresh or cleared scratch range. Counts are workgroups, not invocations.
inline void recordKernel(VkCommandBuffer cmd, VkPipelineLayout layout, VkDescriptorSet set,
                         VkPipeline pipeline, const uint32_t *groups, uint32_t passes) {
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &set, 0, nullptr);
    for (uint32_t i = 0; i < passes; i++) {
        vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_COMPUTE_BIT, 0, 4, &i);
        vkCmdDispatch(cmd, groups[i], 1, 1);
        VkMemoryBarrier b{};
        b.sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER;
        b.srcAccessMask = VK_ACCESS_SHADER_WRITE_BIT;
        b.dstAccessMask = VK_ACCESS_SHADER_READ_BIT | VK_ACCESS_SHADER_WRITE_BIT;
        vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
                             0, 1, &b, 0, nullptr, 0, nullptr);
    }
}
} // namespace studies
