import { Redirect } from "expo-router";

export default function PoemShareEntry() {
  return (
    <Redirect
      href={{
        pathname: "/post/create",
        params: {
          share_type: "post",
          text_only: "1",
          text_category: "poem",
          locked_category: "1",
        },
      }}
    />
  );
}
