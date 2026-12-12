import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SUNGA_COLORS } from '../theme/colors';

interface S1BadgeProps {
  size?: 'sm' | 'md';
}

export const S1Badge: React.FC<S1BadgeProps> = ({ size = 'sm' }) => {
  const isSm = size === 'sm';
  return (
    <View style={[styles.badge, isSm ? styles.badgeSm : styles.badgeMd]}>
      <View style={styles.glyphBox}>
        <Text style={styles.glyphText}>S1</Text>
      </View>
      <Text style={[styles.text, isSm ? styles.textSm : styles.textMd]}>MIS EN AVANT</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 8,
    gap: 4,
  },
  badgeSm: {
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  badgeMd: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  glyphBox: {
    backgroundColor: SUNGA_COLORS.black,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  glyphText: {
    fontFamily: 'System',
    fontWeight: 'bold',
    fontSize: 10,
    color: SUNGA_COLORS.orangePrimary,
  },
  text: {
    fontFamily: 'System',
    fontWeight: 'bold',
    color: SUNGA_COLORS.white,
  },
  textSm: {
    fontSize: 10,
  },
  textMd: {
    fontSize: 12,
  },
});
