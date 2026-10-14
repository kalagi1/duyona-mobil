import React from "react";
import { View } from "react-native";
import { useTheme } from "../../../contexts/ThemeContext";
import useGroupedStories from "../../../components/stories/hooks/useGroupedStories";
import useStoryUsersMap from "../../../components/stories/hooks/useStoryUsersMap";
import useStoryGroupPrivacy from "../../../components/stories/hooks/useStoryGroupPrivacy";
import useStoryController from "../../../components/stories/useStoryController";
import { useAuth } from "../../../hooks/useAuth";
import LookLiveStoriesBarList from "./components/LookLiveStoriesBarList";
import LookLiveStoriesViewerBridge from "./components/LookLiveStoriesViewerBridge";

export default function LookLiveStoriesBarRuntime({
  storyGroups = [],
  onAddStory,
  navigation,
  onViewerVisibleChange,
  large = false,
  noMargin = false,
  noSlider = false,
  noName = false,
  noLarge = false,
  ringThin = false,
  coverLarge = false,
  squareish = false,
  initials = null,
  onFollowPress,
  isFollowingMap = {},
  loadingFollowMap = {},
  onDeleteStory,
}) {
  const theme = useTheme();
  const { user: currentUser } = useAuth() || {};
  const { orderedStoryGroups } = useGroupedStories({
    stories: storyGroups,
    currentUser,
    seenStories: {},
  });
  const userMap = useStoryUsersMap(orderedStoryGroups);
  const { isGroupLocked } = useStoryGroupPrivacy({
    userMap,
    currentUserId: currentUser?.id,
  });
  const controller = useStoryController(orderedStoryGroups, {
    currentUserId: currentUser?.id,
  });
  const activeGroup = orderedStoryGroups[controller.activeGroupIndex] || null;
  const activeLocked = activeGroup ? isGroupLocked(activeGroup) : false;
  const viewerVisible = controller.visible && !activeLocked;

  React.useEffect(() => {
    onViewerVisibleChange?.(viewerVisible);
    return () => onViewerVisibleChange?.(false);
  }, [onViewerVisibleChange, viewerVisible]);

  return (
    <View>
      <LookLiveStoriesBarList
        storyGroups={orderedStoryGroups}
        controller={controller}
        isGroupLocked={isGroupLocked}
        theme={theme}
        onAddStory={onAddStory}
        noMargin={noMargin}
        noName={noName}
        noLarge={noLarge}
        ringThin={ringThin}
        large={large}
        initials={initials}
        noSlider={noSlider}
        coverLarge={coverLarge}
        squareish={squareish}
      />

      <LookLiveStoriesViewerBridge
        viewerVisible={viewerVisible}
        activeLocked={activeLocked}
        activeGroup={activeGroup}
        controller={controller}
        navigation={navigation}
        deleteActiveStory={onDeleteStory}
        onFollowPress={onFollowPress}
        isFollowingMap={isFollowingMap}
        loadingFollowMap={loadingFollowMap}
      />
    </View>
  );
}
