import { useState, useEffect } from 'react';

export type PermissionState = 'prompt' | 'granted' | 'denied' | 'unavailable';

export function usePermissionState(): PermissionState {
  const [state, setState] = useState<PermissionState>('prompt');

  useEffect(() => {
    if (!navigator.permissions || !navigator.mediaDevices) {
      setState('unavailable');
      return;
    }

    let mounted = true;

    navigator.permissions.query({ name: 'camera' as PermissionName }).then((status) => {
      if (!mounted) return;
      setState(status.state as PermissionState);
      status.addEventListener('change', () => {
        if (mounted) setState(status.state as PermissionState);
      });
    }).catch(() => {
      if (mounted) setState('prompt');
    });

    return () => { mounted = false; };
  }, []);

  return state;
}
