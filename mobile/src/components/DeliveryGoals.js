import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HomeColors as C, useHomeType } from '../theme/homeDesign';

export default function DeliveryGoals({ goals, onClaim, claiming }) {
  const type = useHomeType();
  const [expanded, setExpanded] = useState(null);
  if (!goals.length) return null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.title, type.display]}>Delivery goals</Text>
      <Text style={[styles.detail, type.body]}>Complete subscription deliveries and claim Gold Coins at each milestone.</Text>
      {goals.map(goal => {
        const next = goal.milestones.find(item => !item.claimed) || goal.milestones.at(-1);
        const progress = Math.min(goal.progress, next.target);
        const ready = goal.milestones.filter(item => item.claimable).length;
        const open = expanded === goal.id;
        return (
          <View key={goal.id} style={styles.card}>
            <TouchableOpacity accessibilityRole="button" aria-expanded={open}
              onPress={() => setExpanded(open ? null : goal.id)} style={styles.goalToggle}>
              <View style={styles.goalInfo}>
                <Text style={[styles.goalName, type.strong]}>{goal.name}</Text>
                <Text style={[styles.detail, type.body]}>{goal.description}</Text>
                <Text style={[styles.progressLabel, type.strong]}>
                  {next.claimed ? 'Goal complete' : `${progress} / ${next.target} ${goal.unit}`}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${progress / next.target * 100}%` }]} />
                </View>
                {ready > 0 ? <Text style={[styles.ready, type.strong]}>{ready} {ready === 1 ? 'reward' : 'rewards'} ready to claim</Text> : null}
              </View>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.forest} aria-hidden accessible={false} />
            </TouchableOpacity>
            {open && goal.milestones.map(item => (
              <View key={item.id} style={styles.milestone}>
                <View style={styles.goalInfo}>
                  <Text style={[styles.goalName, type.strong]}>{item.target} {goal.unit}</Text>
                  <Text style={[styles.detail, type.body]}>+{item.coins} Gold Coins</Text>
                </View>
                {item.claimed ? <Text style={[styles.ready, type.strong]}>Claimed</Text> : item.claimable ? (
                  <TouchableOpacity style={styles.claimButton} accessibilityRole="button"
                    accessibilityLabel={`Claim ${item.coins} Gold Coins for ${goal.name}`}
                    disabled={Boolean(claiming)} onPress={() => onClaim(item.id)}>
                    {claiming === item.id ? <ActivityIndicator color={C.onGold} /> : (
                      <Text style={[styles.claimText, type.strong]}>Claim</Text>
                    )}
                  </TouchableOpacity>
                ) : <Text style={[styles.detail, type.body]}>In progress</Text>}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
    borderRadius: 17, padding: 16, gap: 8 },
  title: { fontSize: 21, letterSpacing: -0.4, color: C.ink },
  detail: { fontSize: 13, lineHeight: 18, color: C.muted },
  card: { borderRadius: 11, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper },
  goalToggle: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  goalInfo: { flex: 1, gap: 3 },
  goalName: { fontSize: 14, color: C.ink },
  progressLabel: { marginTop: 5, fontSize: 12, color: C.ink },
  progressTrack: { height: 6, borderRadius: 4, backgroundColor: C.sage, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: C.forestAccent },
  ready: { fontSize: 12, color: C.forest },
  milestone: { minHeight: 58, borderTopWidth: 1, borderTopColor: C.line, padding: 10,
    flexDirection: 'row', alignItems: 'center', gap: 8 },
  claimButton: { minWidth: 66, minHeight: 44, alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.gold, borderRadius: 8 },
  claimText: { color: C.onGold, fontSize: 13 },
});
