import { useFeedStyles } from "../../src/theme/feedAppearance";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import PremiumBadge from "../PremiumBadge";
import { getAvatarInitials } from "../../src/lib/avatar";
import { styles as baseStyles } from "./styles";
import { FEED } from "../../src/theme/feed";
const SHADOW_GHOST_ICON = require("../../../assets/images/icon-profile.png");
function AvatarFallback({ uri, label, style, imageStyle, textStyle }) {
  const styles = useFeedStyles(baseStyles);
  if (uri) {
    return <ExpoImage source={{ uri }} style={[style, imageStyle]} cachePolicy="memory-disk" recyclingKey={uri} transition={120} />;
  }

  return (
    <View style={[style, styles.avatarFallbackBase]}>
      <Text style={[styles.avatarFallbackTextBase, textStyle]}>{getAvatarInitials(label)}</Text>
    </View>
  );
}

const PRIMARY = FEED.colors.primary;
export default function PostHeader({
  onOpenDetail,
  isAnonymousPost,
  onProfilePress,
  setAvatarActionsOpen,
  postUserAvatar,
  post,
  postDisplayName,
  postUsername,
  hasPostAudio,
  postMetaLabel,
  postRelativeTime,
  onMorePress
}) {
  const styles = useFeedStyles(baseStyles);
  return (<>
        <View style={styles.postHeader}>
        <View style={styles.postUserRow}>
          <TouchableOpacity
            accessibilityRole="button" accessibilityLabel={isAnonymousPost ? "Rumuz" : `${postDisplayName} profili`}
            disabled={isAnonymousPost}
            style={styles.postAvatar}
            onPress={isAnonymousPost ? undefined : onProfilePress}
            onLongPress={isAnonymousPost ? undefined : () => setAvatarActionsOpen(true)}
            delayLongPress={220}
            activeOpacity={isAnonymousPost ? 1 : 0.7}
          >
            {isAnonymousPost ? (
              <View style={styles.postAnonymousAvatarWrap}>
                <View style={styles.postAnonymousAvatarHalo} />
                <Image
                  source={SHADOW_GHOST_ICON}
                  style={styles.postAnonymousAvatarIcon}
                  resizeMode="contain"
                />
              </View>
            ) : (
              <AvatarFallback
                uri={postUserAvatar}
                label={post?.user?.name || "Kullanıcı"}
                style={styles.postAvatarImg}
                textStyle={styles.postAvatarText}
              />
            )}
          </TouchableOpacity>
          <View style={styles.postMetaWrap}>
            <TouchableOpacity
              accessibilityRole="button" accessibilityLabel={`${postDisplayName} profili`}
              disabled={isAnonymousPost}
              onPress={isAnonymousPost ? undefined : onProfilePress}
              style={styles.postNameRow}
              activeOpacity={isAnonymousPost ? 1 : 0.7}
            >
              <Text style={styles.postName} numberOfLines={1} ellipsizeMode="tail">
                {postDisplayName}
              </Text>
              {!isAnonymousPost && <PremiumBadge user={post?.user} />}
            </TouchableOpacity>
            <View style={styles.postMetaLine}>
              {!isAnonymousPost && postUsername ? (
                <Text style={styles.postUsername} numberOfLines={1}>
                  @{postUsername}
                </Text>
              ) : null}
              {!isAnonymousPost && postUsername ? <Text style={styles.postMetaDot}>·</Text> : null}
              <View style={styles.postTypeWrap}>
                {hasPostAudio ? (
                  <Ionicons name="headset-outline" size={12} color={PRIMARY} />
                ) : null}
                <Text style={styles.postTypeText}>{postMetaLabel}</Text>
              </View>
              {postRelativeTime ? (
                <>
                  <Text style={styles.postMetaDot}>·</Text>
                  <TouchableOpacity accessibilityRole="link" accessibilityLabel="Gönderi detayını aç" disabled={!onOpenDetail} onPress={onOpenDetail}><Text style={styles.postTimeText}>{postRelativeTime}</Text></TouchableOpacity>
                </>
              ) : null}
              {post?.from_following && !post?.reposted_by ? (
                <View style={{ flexDirection: "row", gap: 5 }}>
                  <Text style={styles.postMetaDot}>·</Text>
                  <Text accessibilityLabel="Bu kişiyi takip ediyorsun" style={styles.postTimeText}>Takiptesin</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        {onMorePress ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Gönderi seçenekleri" style={{ minWidth: FEED.touch, minHeight: FEED.touch, alignItems: "center", justifyContent: "center", marginTop: -8, marginRight: -8 }} onPress={event => { event.stopPropagation(); onMorePress?.(post); }}>
            <Ionicons name="ellipsis-horizontal" size={18} color="#94a3b8" />
          </TouchableOpacity>
        ) : (
          <View style={styles.postHeaderRightSpacer} />
        )}
      </View>

</>); }
