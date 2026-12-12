#include <libavcodec/avcodec.h>
#include <libavutil/imgutils.h>
#include <stdlib.h>
#include <string.h>
static const AVCodec *codec; static AVCodecContext *ctx; static AVCodecParserContext *par; static AVPacket *pkt; static AVFrame *frm;
static double info[12];
__attribute__((export_name("h_create"))) int h_create(void) {
  codec = avcodec_find_decoder(AV_CODEC_ID_H264); if (!codec) return -1;
  ctx = avcodec_alloc_context3(codec); par = av_parser_init(AV_CODEC_ID_H264);
  ctx->err_recognition = 0; ctx->thread_count = 1;
  if (avcodec_open2(ctx, codec, NULL) < 0) return -2;
  pkt = av_packet_alloc(); frm = av_frame_alloc(); return 0;
}
__attribute__((export_name("h_malloc"))) void *h_malloc(int n) { return malloc(n); }
__attribute__((export_name("h_free"))) void h_free(void *p) { free(p); }
__attribute__((export_name("h_info"))) double *h_info(void) { return info; }
/* подать кусок потока (Annex B) с меткой pts; возвращает 0 */
__attribute__((export_name("h_send"))) int h_send(uint8_t *data, int len, double pts) {
  while (len > 0) {
    uint8_t *out = NULL; int outn = 0;
    int used = av_parser_parse2(par, ctx, &out, &outn, data, len, (int64_t)pts, (int64_t)pts, 0);
    if (used < 0) return -1;
    data += used; len -= used;
    if (outn) { pkt->data = out; pkt->size = outn; pkt->pts = par->pts; avcodec_send_packet(ctx, pkt); }
  }
  return 0;
}
__attribute__((export_name("h_flush"))) void h_flush(void) { avcodec_flush_buffers(ctx); av_parser_close(par); par = av_parser_init(AV_CODEC_ID_H264); }
/* следующий готовый кадр: 1 — есть (данные в info и плоскостях), 0 — нет */
__attribute__((export_name("h_recv"))) int h_recv(void) {
  if (avcodec_receive_frame(ctx, frm) < 0) return 0;
  info[0] = frm->width; info[1] = frm->height; info[2] = (double)frm->pts;
  info[3] = (double)(uintptr_t)frm->data[0]; info[4] = (double)(uintptr_t)frm->data[1]; info[5] = (double)(uintptr_t)frm->data[2];
  info[6] = frm->linesize[0]; info[7] = frm->linesize[1]; info[8] = !!(frm->flags & AV_FRAME_FLAG_INTERLACED); info[9] = !!(frm->flags & AV_FRAME_FLAG_TOP_FIELD_FIRST); info[10] = frm->sample_aspect_ratio.num; info[11] = frm->sample_aspect_ratio.den;
  return 1;
}
__attribute__((export_name("h_unref"))) void h_unref(void) { av_frame_unref(frm); }
/* догонять эфир: 1 — пропускать кадры, на которые никто не ссылается (быстрее), 0 — расшифровывать всё */
__attribute__((export_name("h_skip"))) void h_skip(int on) { if (ctx) ctx->skip_frame = on ? AVDISCARD_NONREF : AVDISCARD_DEFAULT; }
