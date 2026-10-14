import { Redirect } from "expo-router";
import { useLocalSearchParams } from "expo-router";

export default function PostShareEntry() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: "/post/select", params: { share_type: "post", agenda_id: params?.agenda_id, agenda_title: params?.agenda_title } }} />;
}
