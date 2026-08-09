import * as ImageManipulator from 'expo-image-manipulator';

export async function enhanceCollectibleImage(uri: string) {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [
      { resize: { width: 1200 } },
    ],
    {
      compress: 0.92,
      format: ImageManipulator.SaveFormat.JPEG,
    },
  );

  return result.uri;
}

export async function createThumbnail(uri: string, size = 400) {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: size } }],
    { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG },
  );

  return result.uri;
}

export function suggestCollectibleName(category: string) {
  const adjectives = ['Vintage', 'Rare', 'Limited', 'Classic', 'Premium', 'Shiny'];
  const index = Math.floor(Math.random() * adjectives.length);
  return `${adjectives[index]} ${category.split(' ')[0]}`;
}
