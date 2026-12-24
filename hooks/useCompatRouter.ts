import {useNavigation, useRoute, useFocusEffect as useFocusEffectNav} from '@react-navigation/native';
export const useRouter = () => {
  const nav = useNavigation();
  return {
    push: (arg: any) => {
      if (typeof arg === 'string') return (nav as any).navigate(arg);
      const {pathname, params} = arg || {};
      const name = (pathname || '').replace(/^\//, '') || 'index';
      return (nav as any).navigate(name, params || {});
    },
    replace: (arg: any) => {
      if (typeof arg === 'string') return (nav as any).reset({index:0, routes:[{name: arg}]});
      const {pathname, params} = arg || {};
      const name = (pathname || '').replace(/^\//, '') || 'index';
      return (nav as any).reset({index:0, routes:[{name, params: params || {}}]});
    },
    back: () => (nav as any).canGoBack() ? (nav as any).goBack() : null,
    canGoBack: () => (nav as any).canGoBack(),
  };
};
export const useLocalSearchParams = () => {
  const route: any = useRoute();
  return route.params || {};
};
export const usePathname = () => {
  const route: any = useRoute();
  return route.name === 'index' ? '/' : '/' + route.name;
};
export {useFocusEffectNav as useFocusEffect};
export default {};
