import React, { memo } from "react";

import LookLiveStoriesViewerScreen from "../LookLiveStoriesViewerScreen";

function LookLiveStoriesViewerBridge({
  viewerVisible,
  activeLocked,
  activeGroup,
  controller,
  navigation,
  deleteActiveStory,
  onFollowPress,
  isFollowingMap,
  loadingFollowMap,
}) {
  return (
    <LookLiveStoriesViewerScreen
      visible={viewerVisible}
      group={!activeLocked ? activeGroup : null}
      storyIndex={controller.currentIndex}
      progress={controller.progress}
      onNext={controller.handleNext}
      onPrev={controller.handlePrev}
      onNextGroup={controller.handleNextGroup}
      onPrevGroup={controller.handlePrevGroup}
      onClose={controller.closeStory}
      pauseProgress={controller.pauseProgress}
      resumeProgress={controller.resumeProgress}
      navigation={navigation}
      onDeleteStory={deleteActiveStory}
      onFollowPress={onFollowPress}
      isFollowingMap={isFollowingMap}
      loadingFollowMap={loadingFollowMap}
    />
  );
}

export default memo(LookLiveStoriesViewerBridge);
