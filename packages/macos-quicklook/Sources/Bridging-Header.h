#ifndef LWLABEL_PREVIEW_BRIDGING_HEADER_H
#define LWLABEL_PREVIEW_BRIDGING_HEADER_H

#include <stddef.h>
#include <stdint.h>

int32_t lwlabel_render_png(const char *input_path, const char *fonts_dir, uint32_t max_edge,
                           uint8_t **out_ptr, size_t *out_len);
void lwlabel_free_buffer(uint8_t *ptr, size_t len);

#endif
