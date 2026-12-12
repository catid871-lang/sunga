import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { SUNGA_COLORS } from '../theme/colors';

/**
 * Arrière-plan graphique officiel SUNGA :
 * - Fond noir profond vers bleu nuit discret
 * - Grands cercles lumineux bleus partiellement hors écran
 * - Courbes circulaires technologiques et ligne lumineuse diagonale
 * - Animations lentes natives (opacity / transform uniquement) respectant Reduce Motion
 */
export const BackgroundEffects: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const backdropOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const haloOpacity = useSharedValue(reduceMotion ? 0.92 : 0);
  const topOrbTranslateY = useSharedValue(0);
  const bottomOrbTranslateX = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      backdropOpacity.value = 1;
      haloOpacity.value = 0.92;
      topOrbTranslateY.value = 0;
      bottomOrbTranslateX.value = 0;
      return;
    }

    // 1. Le fond apparaît progressivement
    backdropOpacity.value = withTiming(1, {
      duration: 500,
      easing: Easing.out(Easing.cubic),
    });

    // 2. Les halos bleus deviennent visibles avec un fondu puis respirent lentement
    haloOpacity.value = withDelay(
      140,
      withSequence(
        withTiming(0.95, { duration: 700, easing: Easing.out(Easing.cubic) }),
        withRepeat(
          withSequence(
            withTiming(0.74, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
            withTiming(0.98, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
          ),
          -1,
          false,
        ),
      ),
    );

    // 3. Déplacement très lent et peu coûteux des éléments circulaires
    topOrbTranslateY.value = withRepeat(
      withSequence(
        withTiming(-10, { duration: 5500, easing: Easing.inOut(Easing.sin) }),
        withTiming(8, { duration: 5500, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );

    bottomOrbTranslateX.value = withRepeat(
      withSequence(
        withTiming(10, { duration: 6400, easing: Easing.inOut(Easing.sin) }),
        withTiming(-8, { duration: 6400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
  }, [backdropOpacity, bottomOrbTranslateX, haloOpacity, reduceMotion, topOrbTranslateY]);

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const topOrbAnimatedStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.value,
    transform: [{ translateY: topOrbTranslateY.value }],
  }));

  const bottomOrbAnimatedStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.value,
    transform: [{ translateX: bottomOrbTranslateX.value }],
  }));

  const topCircleSize = Math.max(width * 1.15, 420);
  const bottomCircleSize = Math.max(width * 1.1, 400);

  return (
    <View
      style={StyleSheet.absoluteFillObject}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[StyleSheet.absoluteFillObject, backdropAnimatedStyle]}>
        {/* Dégradé discret noir profond vers bleu nuit */}
        <LinearGradient
          colors={[SUNGA_COLORS.deepBlack, '#030614', SUNGA_COLORS.midnightBlue, SUNGA_COLORS.deepBlack]}
          locations={[0, 0.32, 0.65, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />

        {/* Lignes diagonales discrètes et ondes technologiques */}
        <Svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={StyleSheet.absoluteFillObject}
        >
          <Defs>
            <SvgLinearGradient id="sungaBeam" x1="0%" y1="15%" x2="100%" y2="85%">
              <Stop offset="0%" stopColor={SUNGA_COLORS.electricBlue} stopOpacity={0} />
              <Stop offset="45%" stopColor={SUNGA_COLORS.deepNeonBlue} stopOpacity={0.32} />
              <Stop offset="70%" stopColor={SUNGA_COLORS.electricBlue} stopOpacity={0.22} />
              <Stop offset="100%" stopColor={SUNGA_COLORS.electricBlue} stopOpacity={0} />
            </SvgLinearGradient>
            <RadialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={SUNGA_COLORS.deepNeonBlue} stopOpacity={0.28} />
              <Stop offset="60%" stopColor={SUNGA_COLORS.midnightBlue} stopOpacity={0.1} />
              <Stop offset="100%" stopColor={SUNGA_COLORS.deepBlack} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          {/* Halo central diffus */}
          <Circle cx={width * 0.5} cy={height * 0.52} r={Math.min(width, height) * 0.52} fill="url(#centerGlow)" />

          {/* Ligne lumineuse diagonale discrète */}
          <Line
            x1={-width * 0.1}
            y1={height * 0.24}
            x2={width * 1.05}
            y2={height * 0.78}
            stroke="url(#sungaBeam)"
            strokeWidth={1.5}
          />
          <Line
            x1={width * 0.08}
            y1={height * 0.18}
            x2={width * 1.15}
            y2={height * 0.68}
            stroke={SUNGA_COLORS.electricBlue}
            strokeOpacity={0.07}
            strokeWidth={1}
          />

          {/* Courbes circulaires fines (ondes technologiques) */}
          <Circle
            cx={width * 0.86}
            cy={height * 0.28}
            r={topCircleSize * 0.56}
            fill="none"
            stroke={SUNGA_COLORS.electricBlue}
            strokeOpacity={0.14}
            strokeWidth={1}
          />
          <Circle
            cx={width * 0.12}
            cy={height * 0.78}
            r={bottomCircleSize * 0.57}
            fill="none"
            stroke={SUNGA_COLORS.electricBlue}
            strokeOpacity={0.12}
            strokeWidth={1}
          />
        </Svg>
      </Animated.View>

      {/* Grand cercle lumineux supérieur droit (partiellement hors écran) */}
      <Animated.View
        style={[
          styles.orbWrapper,
          {
            width: topCircleSize,
            height: topCircleSize,
            top: -topCircleSize * 0.1,
            right: -topCircleSize * 0.42,
          },
          topOrbAnimatedStyle,
        ]}
      >
        <Svg width={topCircleSize} height={topCircleSize} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient id="topOrbFill" cx="25%" cy="35%" r="75%">
              <Stop offset="0%" stopColor={SUNGA_COLORS.deepNeonBlue} stopOpacity={0.58} />
              <Stop offset="48%" stopColor={SUNGA_COLORS.midnightBlue} stopOpacity={0.85} />
              <Stop offset="100%" stopColor={SUNGA_COLORS.deepBlack} stopOpacity={0.96} />
            </RadialGradient>
          </Defs>
          <Circle
            cx={100}
            cy={100}
            r={95}
            fill="url(#topOrbFill)"
            stroke={SUNGA_COLORS.electricBlue}
            strokeWidth={2.6}
            strokeOpacity={0.92}
          />
          <Circle
            cx={100}
            cy={100}
            r={95}
            fill="none"
            stroke={SUNGA_COLORS.electricBlue}
            strokeWidth={7}
            strokeOpacity={0.14}
          />
        </Svg>
      </Animated.View>

      {/* Grand cercle lumineux inférieur gauche (partiellement hors écran) */}
      <Animated.View
        style={[
          styles.orbWrapper,
          {
            width: bottomCircleSize,
            height: bottomCircleSize,
            bottom: -bottomCircleSize * 0.22,
            left: -bottomCircleSize * 0.44,
          },
          bottomOrbAnimatedStyle,
        ]}
      >
        <Svg width={bottomCircleSize} height={bottomCircleSize} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient id="bottomOrbFill" cx="72%" cy="40%" r="72%">
              <Stop offset="0%" stopColor={SUNGA_COLORS.deepNeonBlue} stopOpacity={0.54} />
              <Stop offset="52%" stopColor={SUNGA_COLORS.midnightBlue} stopOpacity={0.86} />
              <Stop offset="100%" stopColor={SUNGA_COLORS.deepBlack} stopOpacity={0.96} />
            </RadialGradient>
          </Defs>
          <Circle
            cx={100}
            cy={100}
            r={95}
            fill="url(#bottomOrbFill)"
            stroke={SUNGA_COLORS.electricBlue}
            strokeWidth={2.6}
            strokeOpacity={0.88}
          />
          <Circle
            cx={100}
            cy={100}
            r={95}
            fill="none"
            stroke={SUNGA_COLORS.electricBlue}
            strokeWidth={7}
            strokeOpacity={0.13}
          />
        </Svg>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  orbWrapper: {
    position: 'absolute',
  },
});
