CXXFLAGS ?= -O2 -Wall -Wextra -Wno-missing-field-initializers
SHADERS := $(wildcard *.comp *.vert *.frag)
all: build/render shaders

shaders: $(SHADERS:%=build/%.spv)

build/render: render.cpp layout.h growth.hpp | build
	$(CXX) -std=c++17 $(CXXFLAGS) $< -o $@ -lvulkan -lpng

build/%.spv: % layout.h $(wildcard *.glsl) | build
	glslc --target-env=vulkan1.3 $< -o $@
	spirv-val --target-env vulkan1.3 $@

build:
	mkdir -p $@

test: all
	node --test check.mjs

.PHONY: all test shaders

compute: $(patsubst %,build/%.spv,$(wildcard *.comp))
.PHONY: compute
