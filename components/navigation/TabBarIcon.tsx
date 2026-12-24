import React from 'react';
import {Text} from 'react-native';
export default function TabBarIcon(props: any) {
  const {name, size=20, color='#fff', style} = props || {};
  return <Text style={[{fontSize:size,color}, style]}>{name ? '•' : ''}</Text>;
}
