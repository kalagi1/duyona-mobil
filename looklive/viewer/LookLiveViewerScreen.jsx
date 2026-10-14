import React, { useMemo } from "react";

import StoriesViewerScreen from "../../../components/stories/StoriesViewer/StoriesViewerScreen";
import { normalizeLookLiveGroup } from "../model/normalizeLookLiveStory";

export default function LookLiveViewerScreen(props) {
  const normalizedGroup = useMemo(
    () => normalizeLookLiveGroup(props.group),
    [props.group]
  );

  return (
    <StoriesViewerScreen
      {...props}
      group={normalizedGroup}
    />
  );
}
