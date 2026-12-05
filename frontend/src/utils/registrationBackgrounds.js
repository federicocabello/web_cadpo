export const emptyRegistrationBackgrounds = { photos: [], videos: [] };

export const toRegistrationBackgrounds = response => ({
  photos: response?.data || [],
  videos: (response?.videos || []).map(video => ({ url: video.url, sound: Boolean(video.sonido) })),
});
