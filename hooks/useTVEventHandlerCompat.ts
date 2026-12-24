import {useEffect} from 'react';
import {TVEventHandler} from 'react-native';

export function useTVEventHandlerCompat(handler: (evt: any) => void) {
  useEffect(() => {
    const h: any = new (TVEventHandler as any)();
    const cb = (_cmp: any, evt: any) => handler(evt || _cmp);
    if (h.enable) h.enable(null, cb);
    else if (h.addListener) h.addListener(cb);
    return () => { try { h.disable?.(); h.remove?.(); } catch (e) {} };
  }, [handler]);
}

export type HWEvent = any;
