#version 460
layout(location = 3) in float margin;
void main() {
    if (margin < 0.)
        discard;
}
