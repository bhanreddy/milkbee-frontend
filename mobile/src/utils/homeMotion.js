import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

export function useHomeMotion() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      changed = true;
      setEnabled(!reduced);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (active && !changed) setEnabled(!reduced);
    }).catch(() => {});
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);
  return enabled;
}

export function useEntrance(active, duration, delay = 0) {
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, duration, delay, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web'
    });
    animation.start();
    return () => animation.stop();
  }, [active, delay, duration, progress]);
  return progress;
}

export const motionRange = (progress, from, to) => progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
