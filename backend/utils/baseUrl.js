export default function getBaseUrl() {
  return process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || '';
}
