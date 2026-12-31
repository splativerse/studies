CXXFLAGS ?= -O2 -Wall -Wextra
KERNELS := $(wildcard *.comp)
all: build/kernel $(KERNELS:%=build/%.spv)
build/kernel: kernel.cpp | build
	$(CXX) -std=c++17 $(CXXFLAGS) $< -o $@ -lvulkan
build/%.spv: % *.glsl | build
	glslc --target-env=vulkan1.1 $< -o $@
	spirv-val --target-env vulkan1.1 $@
build:
	mkdir -p $@
.PHONY: all

test: all
	node --test check.mjs
	$(MAKE) -C ../plantae/vulkan test
.PHONY: test
