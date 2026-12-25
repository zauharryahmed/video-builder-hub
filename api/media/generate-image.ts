import {
  handleGenerateImageRequest,
  type ApiRequestLike,
  type ApiResponseLike,
} from '../_lib/geminiMedia';

export default async function handler(req: ApiRequestLike, res: ApiResponseLike) {
  await handleGenerateImageRequest(req, res);
}
