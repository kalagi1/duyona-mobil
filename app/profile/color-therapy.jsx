import { router } from "expo-router";
import ColorGame from "../components/games/ColorGame";

export default function ColorTherapyScreen() {
  return <ColorGame onBack={() => router.back()} />;
}
