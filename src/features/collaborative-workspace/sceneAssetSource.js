import { resourceLibraryRepository } from "../../lib/data/resourceLibraryRepository";

export async function loadSceneAssetSource(assetId) {
  return resourceLibraryRepository.loadSource(assetId);
}

export function releaseSceneAssetSource(assetId, source) {
  if (source?.startsWith("blob:")) URL.revokeObjectURL(source);
}
