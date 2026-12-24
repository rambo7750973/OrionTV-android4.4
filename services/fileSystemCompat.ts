export const documentDirectory = null;
export const readDirectoryAsync = async () => [];
export const deleteAsync = async () => {};
export const createDownloadResumable = () => ({ downloadAsync: async () => ({ uri: null }) });
export const getInfoAsync = async () => ({ exists: false });
export const getContentUriAsync = async (uri) => uri;
export default { documentDirectory, readDirectoryAsync, deleteAsync, createDownloadResumable, getInfoAsync, getContentUriAsync };
