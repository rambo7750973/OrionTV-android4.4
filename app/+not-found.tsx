import React from 'react';
import {View, Text, StyleSheet} from 'react-native';

export default function NotFoundScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>页面不存在</Text>
      <Text style={styles.link}>返回首页</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  container:{flex:1,alignItems:'center',justifyContent:'center',padding:20,backgroundColor:'#000'},
  title:{fontSize:20,fontWeight:'bold',color:'#fff'},
  link:{marginTop:15,paddingVertical:15,color:'#4da3ff'},
});
