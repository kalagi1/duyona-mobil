import { Redirect } from "expo-router";

export default function BookShareEntry() {
  return (
    <Redirect
      href={{
        pathname: "/post/create",
        params: {
          share_type: "post",
          text_only: "1",
          text_category: "book",
          locked_category: "1",
        },
      }}
    />
  );
}
