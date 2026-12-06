import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { PROFILE_POST_TABS } from "../src/lib/profilePostTabs";

const TAB_ICONS = {
  all: ["grid-outline", "grid"],
  thoughts: ["chatbubble-ellipses-outline", "chatbubble-ellipses"],
  books: ["book-outline", "book"],
  poems: ["leaf-outline", "leaf"],
  photos: ["images-outline", "images"],
  videos: ["videocam-outline", "videocam"],
  audio: ["mic-outline", "mic"],
  reposts: ["repeat-outline", "repeat"],
  psychologist: ["person-circle-outline", "person-circle"],
};

function ProfileTab({ tab, active, onPress, onLayout, animateLabels, hideActiveIcon }) {
  const [progress] = useState(() => new Animated.Value(active ? 1 : 0));
  const [labelWidth, setLabelWidth] = useState(() => Math.ceil(tab.label.length * 10 + 8));
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: active ? 1 : 0,
      // Ikonlu gecis gozle izlenebilsin diye daha yavas.
      duration: hideActiveIcon ? 550 : 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [active, progress, hideActiveIcon]);
  return (
    <TouchableOpacity
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
      activeOpacity={0.8}
      onPress={onPress}
      onLayout={onLayout}
      style={styles.tab}
    >
      {animateLabels && <Text
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        numberOfLines={1}
        style={[styles.text, styles.measureText]}
        onTextLayout={event => {
          const measured = event.nativeEvent.lines?.[0]?.width;
          if (measured > 0) setLabelWidth(Math.ceil(measured) + 8);
        }}
      >{tab.label}</Text>}
      <View style={styles.labelRow}>
        {hideActiveIcon ? (
          // Secili sekmede ikon daralarak kaybolur, yalniz yazi kalir.
          <Animated.View style={{
            width: progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            overflow: "hidden",
          }}>
            <Ionicons name={(tab.icons || TAB_ICONS[tab.key] || TAB_ICONS.all)[0]} size={24} color="#8A909C" />
          </Animated.View>
        ) : (
          <Ionicons name={(tab.icons || TAB_ICONS[tab.key] || TAB_ICONS.all)[active ? 1 : 0]} size={24} color={active ? "#A34A38" : "#8A909C"} />
        )}
        {!animateLabels && active && <Text numberOfLines={1} style={styles.text}>{tab.label}</Text>}
        {animateLabels && <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{
          width: progress.interpolate({ inputRange: [0, 1], outputRange: [0, labelWidth] }),
          overflow: "hidden",
          opacity: progress,
        }}>
          <Animated.Text numberOfLines={1} style={[styles.text, {
            width: labelWidth,
            transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
          }]}>{tab.label}</Animated.Text>
        </Animated.View>}
      </View>
      {active && <View style={styles.underline} />}
    </TouchableOpacity>
  );
}

export default function ProfilePostTabs({ activeTab, onChange, tabs = PROFILE_POST_TABS, centered = false, animateLabels = true, hideActiveIcon = false }) {
  const scrollRef = useRef(null);
  const selectedLayout = useRef(null);
  const viewportWidth = useRef(0);
  const revealSelected = () => {
    const layout = selectedLayout.current;
    if (!layout) return;
    scrollRef.current?.scrollTo({
      x: Math.max(0, layout.x + layout.width / 2 - viewportWidth.current / 2),
      animated: true,
    });
  };
  return (
    <View onLayout={event => { viewportWidth.current = event.nativeEvent.layout.width; }} style={styles.container}>
      <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={[styles.row, centered && styles.centeredRow]} onContentSizeChange={revealSelected}>
        {tabs.map(tab => (
          <ProfileTab
            key={tab.key}
            tab={tab}
            active={tab.key === activeTab}
            animateLabels={animateLabels}
            hideActiveIcon={hideActiveIcon}
            onPress={() => onChange(tab.key)}
            onLayout={event => {
              if (tab.key === activeTab) selectedLayout.current = event.nativeEvent.layout;
            }}
          />
        ))}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { alignSelf: "stretch", width: "100%", paddingVertical: 0, marginHorizontal: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB" },
  scroll: { width: "100%" },
  row: { alignItems: "center", paddingHorizontal: 0, gap: 0 },
  centeredRow: { flexGrow: 1, justifyContent: "center" },
  tab: { height: 48, overflow: "hidden", alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 0 },
  text: { paddingLeft: 6, fontSize: 13, fontWeight: "800", letterSpacing: -0.2, color: "#202531" },
  measureText: { position: "absolute", width: 1000, left: 0, top: 0, paddingLeft: 0, opacity: 0 },
  underline: { position: "absolute", bottom: 0, left: 0, right: 0, height: 2.5, borderRadius: 0, backgroundColor: "#A34A38" },
});
