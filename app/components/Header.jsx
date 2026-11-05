import { router } from "expo-router";
import AppHeader from "./AppHeader";

export default function Header({ title }) {
  return <AppHeader title={title} showBack onBackPress={() => router.back()} safeTop />;
}
