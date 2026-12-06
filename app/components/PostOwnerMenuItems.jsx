import { Text, TouchableOpacity } from "react-native";
import BookStatusMenuItem from "./BookStatusMenuItem";
import RepostPermissionMenuItem from "./RepostPermissionMenuItem";

export default function PostOwnerMenuItems({
  post, ownerId, busy, onDelete, onArchive, onUpdate, itemStyle, textStyle, dangerTextStyle,
}) {
  return <>
    <BookStatusMenuItem post={post} busy={busy} onUpdate={onUpdate} style={itemStyle} textStyle={textStyle} />
    <TouchableOpacity accessibilityRole="button" style={itemStyle} disabled={busy} onPress={() => onDelete(post)}>
      <Text style={[textStyle, dangerTextStyle]}>Sil</Text>
    </TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" style={itemStyle} disabled={busy} onPress={() => onArchive(post)}>
      <Text style={textStyle}>Arşive Al</Text>
    </TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" style={itemStyle} disabled={busy} onPress={() => onUpdate(post, { hide_likes: !post.hide_likes })}>
      <Text style={textStyle}>{post.hide_likes ? "Beğenileri Göster" : "Beğenileri Gizle"}</Text>
    </TouchableOpacity>
    <RepostPermissionMenuItem post={post} ownerId={ownerId} busy={busy} onUpdate={onUpdate} style={itemStyle} textStyle={textStyle} />
    <TouchableOpacity accessibilityRole="button" style={itemStyle} disabled={busy} onPress={() => onUpdate(post, { comments_closed: !post.comments_closed })}>
      <Text style={textStyle}>{post.comments_closed ? "Yorumları Aç" : "Yorum Yapmayı Engelle"}</Text>
    </TouchableOpacity>
  </>;
}
