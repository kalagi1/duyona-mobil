import { useEffect } from "react";
import {
  useNavigation as useRNNavigation,
  useRoute as useRNRoute,
  useIsFocused as useRNIsFocused,
} from "@react-navigation/native";

/**
 * Bu uygulama hibrit: birincil router expo-router, ama Tabs.tsx / RootNavigator.js
 * NavigationIndependentTree ile izole bir klasik react-navigation agaci mount ediyor.
 * Bir ekran bu klasik agacin ICINDE render edilirse react-navigation hook'lari
 * calisir; DISINDA (duz bir expo-router route'u olarak) render edilirse
 * "Couldn't find a navigation object" ile throw eder ve ekran cokerdi.
 *
 * Bu modul o hook'larin guvenli surumlerini veriyor: context yoksa throw etmek
 * yerine makul bir fallback donuyor.
 */

export function useNavigation() {
  try {
    return useRNNavigation();
  } catch {
    return null;
  }
}

export function useRoute() {
  try {
    return useRNRoute();
  } catch {
    return { key: "", name: "", params: {} };
  }
}

export function useIsFocused() {
  try {
    return useRNIsFocused();
  } catch {
    // Duz route: her zaman odakli kabul et.
    return true;
  }
}

export function useFocusEffect(effect) {
  let navigation = null;
  try {
    navigation = useRNNavigation();
  } catch {
    navigation = null;
  }

  useEffect(() => {
    let cleanup = effect();
    let unsub;
    if (navigation && typeof navigation.addListener === "function") {
      unsub = navigation.addListener("focus", () => {
        if (typeof cleanup === "function") cleanup();
        cleanup = effect();
      });
    }
    return () => {
      if (typeof cleanup === "function") cleanup();
      if (typeof unsub === "function") unsub();
    };
    // effect zaten useCallback ile memoize edilmeli (react-navigation kurali)
  }, [navigation, effect]);
}
