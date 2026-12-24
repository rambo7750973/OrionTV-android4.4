import {Linking} from 'react-native';
export const startActivityAsync = async (_action, {data}) => {
  if (data) await Linking.openURL(data);
};
export default { startActivityAsync };
