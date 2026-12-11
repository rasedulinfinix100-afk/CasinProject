export const PROFILE_AVATARS: string[] = ['av-1.png', 'av-2.png', 'av-3.png', 'av-4.png', 'av-5.png', 'av-6.png', 'av-7.png', 'av-8.png', 'av-9.png', 'av-10.png', 'av-11.png', 'av-12.png', 'av-13.png', 'av-14.png', 'av-15.png', 'av-16.png', 'av-17.png', 'av-18.png', 'av-19.png', 'av-20.png', 'av-21.png', 'av-22.png', 'av-23.png', 'av-24.png', 'av-25.png', 'av-26.png', 'av-27.png', 'av-28.png', 'av-30.png', 'av-33.png', 'av-34.png', 'av-35.png', 'av-36.png', 'av-37.png', 'av-38.png', 'av-39.png', 'av-40.png', 'av-41.png', 'av-42.png', 'av-43.png', 'av-44.png', 'av-45.png', 'av-46.png', 'av-47.png', 'av-48.png', 'av-49.png', 'av-50.png', 'av-51.png', 'av-52.png', 'av-53.png', 'av-54.png', 'av-55.png', 'av-56.png', 'av-57.png', 'av-58.png', 'av-59.png', 'av-60.png', 'av-61.png', 'av-62.png', 'av-63.png', 'av-64.png', 'av-65.png', 'av-66.png', 'av-67.png', 'av-68.png', 'av-69.png', 'av-70.png', 'av-71.png', 'av-72.png'];

export const getProfileAvatarStorageKey = (userId: string) =>
  `casino:profile-avatar:v1:${userId}`;

export const getProfileAvatarUrl = (filename: string) =>
  `/CasinProject/images/avatars/${filename}`;
