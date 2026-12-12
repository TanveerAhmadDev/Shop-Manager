import { useMemo, useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

function SkeletonBlock({
  width,
  height,
  radius = 8,
  color,
}: {
  width: number | `${number}%`;
  height: number;
  radius?: number;
  color: string;
}) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 850,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 850,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: color,
        opacity,
      }}
    />
  );
}

export default function AppLoading() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const skeletonColor = colors.border;
  const lightSkeleton = colors.surfaceSecondary;

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View style={styles.content}>
        {/* Fixed shop header */}
        <View style={styles.fixedHeader}>
          <View style={styles.brandRow}>
            <SkeletonBlock
              width={37}
              height={37}
              radius={12}
              color={colors.primary}
            />

            <View style={{ marginLeft: 10 }}>
              <SkeletonBlock width={105} height={14} color={colors.onHeaderMuted} />
            </View>

            <View style={{ marginLeft: "auto" }}>
              <SkeletonBlock
                width={62}
                height={23}
                radius={12}
                color={colors.onHeaderMuted}
              />
            </View>
          </View>
        </View>

        {/* Today's Overview */}
        <View style={styles.salesSection}>
          <View style={styles.sectionHeading}>
            <SkeletonBlock width={145} height={19} color={skeletonColor} />

            <SkeletonBlock
              width={55}
              height={25}
              radius={20}
              color={lightSkeleton}
            />
          </View>

          {/* Sales Summary */}
          <View
            style={[
              styles.salesSummary,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <SkeletonBlock
              width={41}
              height={41}
              radius={13}
              color={lightSkeleton}
            />

            <View style={{ marginTop: 15 }}>
              <SkeletonBlock width={105} height={12} color={skeletonColor} />
            </View>

            <View style={{ marginTop: 9 }}>
              <SkeletonBlock width={135} height={30} color={skeletonColor} />
            </View>

            <View style={{ marginTop: 9 }}>
              <SkeletonBlock width="70%" height={11} color={lightSkeleton} />
            </View>
          </View>

          {/* Metrics */}
          <View
            style={[
              styles.metricsRow,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {[1, 2, 3].map((item) => (
              <View key={item} style={styles.metric}>
                <SkeletonBlock
                  width={35}
                  height={35}
                  radius={11}
                  color={lightSkeleton}
                />

                <View style={{ marginTop: 9 }}>
                  <SkeletonBlock width={48} height={15} color={skeletonColor} />
                </View>

                <View style={{ marginTop: 7 }}>
                  <SkeletonBlock width={65} height={10} color={lightSkeleton} />
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Manage Business */}
        <View style={styles.actionsSection}>
          <View style={styles.sectionHeading}>
            <View style={{ gap: 8 }}>
              <SkeletonBlock width={155} height={19} color={skeletonColor} />

              <SkeletonBlock width={115} height={11} color={lightSkeleton} />
            </View>

            <SkeletonBlock
              width={39}
              height={39}
              radius={13}
              color={lightSkeleton}
            />
          </View>

          {/* Business shortcuts */}
          <View
            style={[
              styles.actionList,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {[1, 2, 3, 4].map((item) => (
              <View
                key={item}
                style={[
                  styles.actionItem,
                  item !== 4 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <SkeletonBlock
                  width={43}
                  height={43}
                  radius={13}
                  color={lightSkeleton}
                />

                <View style={{ flex: 1, gap: 8 }}>
                  <SkeletonBlock
                    width="45%"
                    height={13}
                    color={skeletonColor}
                  />

                  <SkeletonBlock
                    width="65%"
                    height={10}
                    color={lightSkeleton}
                  />
                </View>

                <SkeletonBlock
                  width={18}
                  height={18}
                  radius={5}
                  color={lightSkeleton}
                />
              </View>
            ))}
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <SkeletonBlock
            width={38}
            height={3}
            radius={5}
            color={colors.primary}
          />

          <View style={{ marginTop: 13 }}>
            <SkeletonBlock width={105} height={10} color={skeletonColor} />
          </View>

          <View style={{ marginTop: 7 }}>
            <SkeletonBlock width={155} height={11} color={lightSkeleton} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
  },

  content: {
    flex: 1,
    overflow: "hidden",
  },

  fixedHeader: {
    backgroundColor: colors.headerBackground,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 13,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
  },

  salesSection: {
    paddingHorizontal: 20,
    marginTop: 27,
  },

  sectionHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },

  salesSummary: {
    borderRadius: 19,
    padding: 19,
    borderWidth: 1,
  },

  metricsRow: {
    flexDirection: "row",
    marginTop: 12,
    borderRadius: 17,
    paddingVertical: 17,
    borderWidth: 1,
  },

  metric: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  actionsSection: {
    paddingHorizontal: 20,
    marginTop: 30,
  },

  actionList: {
    marginTop: 4,
    borderRadius: 17,
    paddingHorizontal: 14,
    borderWidth: 1,
    overflow: "hidden",
  },

  actionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    gap: 13,
  },

  footer: {
    alignItems: "center",
    marginTop: 32,
  },
});
