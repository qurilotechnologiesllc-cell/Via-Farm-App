import { ScreenRefreshContext, useScreenRefresh } from "@/hooks/use-screen-refresh";
import Header from '@/components/vendors/Header'
import React from 'react'
import { RefreshControl, ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import OrderAllVendors from '../../components/vendors/OrderAllVendors'
import { moderateScale } from '../Responsive'

const Order = () => {
  const { register, refreshing, onRefresh } = useScreenRefresh();
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Header />
      <ScreenRefreshContext.Provider value={register}>
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} style={styles.scroll} contentContainerStyle={{ paddingBottom:moderateScale(30) }}>
          <OrderAllVendors />
        </ScrollView>
      </ScreenRefreshContext.Provider>
    </SafeAreaView>
  )
}

export default Order

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',  
  },
  scroll: {
    flex: 1,
    backgroundColor: '#fff', 
  }
})
