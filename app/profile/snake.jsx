import { router } from "expo-router";
import SnakeGame from "../components/games/SnakeGame";

export default function SnakeScreen() {
  return <SnakeGame onBack={() => router.back()} />;
}
