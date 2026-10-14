import { router } from "expo-router";
import StroopGame from "../components/games/StroopGame";

export default function StroopScreen() {
  return <StroopGame onBack={() => router.back()} />;
}
