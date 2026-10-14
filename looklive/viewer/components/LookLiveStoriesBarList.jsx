import React, { memo, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import AppFlashList from "../../../../performance/AppFlashList";
import StoryAvatarVisual from "../../../../components/stories/StoryAvatarVisual";

const HORIZONTAL_INSET = 14;

function LookLiveStoriesBarList({
  storyGroups,
  controller,
  isGroupLocked,
  theme,
  onAddStory,
  noMargin,
  noName,
  noLarge,
  ringThin,
  large,
  initials,
  noSlider,
  coverLarge,
  squareish = false,
}) {
  const avatarSize = large ? 72 : noLarge ? 42 : coverLarge ? 68 : 82;
  const canScrollStories = !noSlider && storyGroups.length > 1;

  const contentContainerStyle = useMemo(
    () => ({
      paddingLeft: 0,
      paddingRight: noSlider ? 0 : HORIZONTAL_INSET,
    }),
    [noSlider]
  );

  return (
    <AppFlashList
      horizontal
      data={storyGroups}
      estimatedItemSize={Math.max(88, avatarSize + (noName ? 8 : 22))}
      keyExtractor={(item) => String(item?.groupKey || item?.id)}
      scrollEnabled={canScrollStories}
      bounces={canScrollStories}
      alwaysBounceHorizontal={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={contentContainerStyle}
      renderItem={({ item, index }) => {
        const storyCount = Math.max(
          Number(item?.storyCount || 0) || 0,
          Array.isArray(item?.stories) ? item.stories.length : 0,
          Array.isArray(item?.images) ? item.images.length : 0
        );
        const hasStory = storyCount > 0;
        const pendingCount = Math.max(
          0,
          Number(item?.pending_count ?? item?.pendingCount ?? 0) || 0
        );
        const labelWidth = noName ? avatarSize : Math.max(avatarSize + 14, 82);

        return (
          <Pressable
            onPress={() => {
              if (isGroupLocked(item)) return;
              if (item?.isSelf && !hasStory) {
                onAddStory?.();
                return;
              }
              controller.openStory(index);
            }}
            style={[
              styles.itemWrap,
              {
                width: labelWidth,
                marginRight: noMargin ? 0 : noName ? 10 : 14,
              },
            ]}
          >
            <View style={styles.avatarWrap}>
              <StoryAvatarVisual
                avatarUri={item?.cover}
                name={item?.name}
                initials={initials}
                theme={theme}
                size={avatarSize}
                hasStory={hasStory}
                isSeen={controller.seenStories[item.groupKey || item.id]}
                isSelf={!!item?.isSelf}
                ringThin={ringThin}
                squareish={squareish}
                showAddButton={!!item?.isSelf && !noLarge}
                onAddStory={onAddStory}
              />
            </View>

            {!noName ? (
              <View style={styles.metaWrap}>
                <Text
                  style={[styles.name, { color: theme.colors.text, width: labelWidth }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.74}
                >
                  {item?.isSelf ? "Hikayen" : item?.name}
                </Text>
                {item?.isSelf && pendingCount > 0 ? (
                  <View
                    style={[
                      styles.pendingPill,
                      {
                        backgroundColor: theme.isDark
                          ? "rgba(255,255,255,0.08)"
                          : "rgba(17,24,39,0.06)",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pending,
                        {
                          color:
                            theme.colors.subText ||
                            theme.colors.textSecondary ||
                            theme.colors.text,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      Yükleniyor
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  itemWrap: {
    alignItems: "center",
    paddingVertical: 2,
  },
  avatarWrap: {
    position: "relative",
  },
  metaWrap: {
    alignItems: "center",
    marginTop: 7,
    minHeight: 28,
  },
  name: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  pendingPill: {
    marginTop: 4,
    paddingHorizontal: 8,
    minHeight: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  pending: {
    fontSize: 9.5,
    lineHeight: 11,
    fontWeight: "700",
    textAlign: "center",
    opacity: 0.88,
  },
});

export default memo(LookLiveStoriesBarList);
