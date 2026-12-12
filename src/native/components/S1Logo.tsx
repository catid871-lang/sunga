import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SUNGA_COLORS } from '../theme/colors';

interface S1LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full';
}

export const S1Logo: React.FC<S1LogoProps> = ({ size = 'md', variant = 'icon' }) => {
  const sizeMap = {
    sm: { container: 28, text: 12 },
    md: { container: 36, text: 15 },
    lg: { container: 48, text: 20 },
    xl: { container: 64, text: 26 },
  };

  const dim = sizeMap[size];

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.glyphContainer,
          {
            width: dim.container,
            height: dim.container,
            borderRadius: dim.container * 0.3,
          },
        ]}
      >
        <Text style={[styles.glyphS, { fontSize: dim.text }]}>S</Text>
        <Text style={[styles.glyph1, { fontSize: dim.text }]}>1</Text>
        <View style={styles.dot} />
      </View>
      {variant === 'full' ? (
        <View style={styles.fullTextContainer}>
          <Text style={styles.sungaText}>SUNGA</Text>
          <Text style={styles.oneText}>ONE</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  glyphContainer: {
    backgroundColor: SUNGA_COLORS.black,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  glyphS: {
    fontFamily: 'System',
    fontWeight: 'bold',
    color: SUNGA_COLORS.orangePrimary,
  },
  glyph1: {
    fontFamily: 'System',
    fontWeight: 'bold',
    color: SUNGA_COLORS.white,
  },
  dot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.black,
  },
  fullTextContainer: {
    justifyContent: 'center',
  },
  sungaText: {
    fontFamily: 'System',
    fontWeight: 'bold',
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  oneText: {
    fontFamily: 'System',
    fontWeight: 'bold',
    fontSize: 10,
    color: SUNGA_COLORS.orangePrimary,
  },
});
