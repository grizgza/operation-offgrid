import { NativeInferenceService } from '#services/native_inference_service'

export default class NativeInferenceProvider {
  async shutdown() {
    await NativeInferenceService.instance().shutdown()
  }
}
