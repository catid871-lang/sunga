import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { SUNGA_COLORS } from '../theme/colors';

/**
 * Arrière-plan graphique SUNGA (Orange + Noir + Blanc) :
 * - Conservation intégrale des cercles, courbes, halos subtils et proportions
 * - Fond principal #FFFFFF avec très légère nuance #F2F2F2
 * - Cercles/courbes noirs et gris clair, halos subtils orange (#FF7900 / #FF922E)
 */
export const BackgroundEffects: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const backdropOpacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      backdropOpacity.value = 1;
      return;
    }

    backdropOpacity.value = withTiming(1, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });
  }, [backdropOpacity, reduceMotion]);

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const topCircleSize = Math.max(width * 0.92, 340);
  const bottomCircleSize = Math.max(width * 0.9, 320);

  return (
    <View
      style={StyleSheet.absoluteFillObject}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[StyleSheet.absoluteFillObject, backdropAnimatedStyle]}>
        <LinearGradient
          colors={[SUNGA_COLORS.white, SUNGA_COLORS.lightGray, SUNGA_COLORS.white]}
          locations={[0, 0.5, 1]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />

        {/* Cercles périphériques conservés à l'identique (halos orange subtils + tracés orange/noir) */}
        <View
          style={[
            styles.orbWrapper,
            {
              width: topCircleSize,
              height: topCircleSize,
              top: -topCircleSize * 0.36,
              right: -topCircleSize * 0.46,
            },
          ]}
        >
          <Svg width={topCircleSize} height={topCircleSize} viewBox="0 0 200 200">
            <Defs>
              <RadialGradient id="topOrbFill" cx="35%" cy="40%" r="70%">
                <Stop offset="0%" stopColor={SUNGA_COLORS.orangePrimary} stopOpacity={0.14} />
                <Stop offset="62%" stopColor={SUNGA_COLORS.lightGray} stopOpacity={0.45} />
                <Stop offset="100%" stopColor={SUNGA_COLORS.white} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle
              cx={100}
              cy={100}
              r={94}
              fill="url(#topOrbFill)"
              stroke={SUNGA_COLORS.orangePrimary}
              strokeWidth={1.8}
              strokeOpacity={0.42}
            />
          </Svg>
        </View>

        <View
          style={[
            styles.orbWrapper,
            {
              width: bottomCircleSize,
              height: bottomCircleSize,
              bottom: -bottomCircleSize * 0.38,
              left: -bottomCircleSize * 0.48,
            },
          ]}
        >
          <Svg width={bottomCircleSize} height={bottomCircleSize} viewBox="0 0 200 200">
            <Defs>
              <SvgLinearGradient id="bottomArc" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={SUNGA_COLORS.orangeBright} stopOpacity={0.35} />
                <Stop offset="100%" stopColor={SUNGA_COLORS.black} stopOpacity={0.16} />
              </SvgLinearGradient>
            </Defs>
            <Circle
              cx={100}
              cy={100}
              r={94}
              fill="none"
              stroke="url(#bottomArc)"
              strokeWidth={1.8}
            />
          </Svg>
        </View>

        {/* Subtile courbe d'horizon conservée */}
        <Svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={StyleSheet.absoluteFillObject}
        >
          <Circle
            cx={width * 0.5}
            cy={height * 0.5}
            r={Math.max(width, height) * 0.62}
            fill="none"
            stroke={SUNGA_COLORS.black}
            strokeOpacity={0.07}
            strokeWidth={1.2}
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
