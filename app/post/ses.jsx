import { Redirect } from "expo-router";

export default function AudioShareEntry() {
  return (
    <Redirect
      href={{
        pathname: "/post/create",
        params: {
          share_type: "post",
          text_only: "1",
          text_category: "audio",
          locked_category: "1",
        },
      }}
    />
  );
}
