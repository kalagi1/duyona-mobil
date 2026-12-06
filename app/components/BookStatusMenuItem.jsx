import { Text, TouchableOpacity } from "react-native";
import { parseTextPostCaption } from "../src/lib/textPostLayout";

// Kitap notu gonderisinin sahibine "bitirdim / okuyorum" secenegi.
export default function BookStatusMenuItem({ post, busy, onUpdate, style, textStyle }) {
  const book = parseTextPostCaption(post?.caption).layout?.book;
  if (!book) return null;
  const done = book.status === "bitti";
  const label = done ? "Hâlâ okuyorum" : "Kitabı bitirdim";
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={busy} style={style}
      onPress={() => onUpdate(post, { book_status: done ? "okuyor" : "bitti" })}>
      <Text style={textStyle}>{label}</Text>
    </TouchableOpacity>
  );
}
