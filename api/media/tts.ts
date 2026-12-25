import {
  handleTtsRequest,
  type ApiRequestLike,
  type ApiResponseLike,
} from '../_lib/geminiMedia';

export default async function handler(req: ApiRequestLike, res: ApiResponseLike) {
  await handleTtsRequest(req, res);
}
