import { ScreenRefreshContext, useScreenRefresh } from "@/hooks/use-screen-refresh";
import Banner from '@/components/common/BannerCard'
import Chart from '@/components/vendors/chart'
import Header from '@/components/vendors/Header'
import MyRecentListing from '@/components/vendors/MyRecentListing'
import Revenue from '@/components/vendors/Revenue'
import OrderDetails from '@/components/vendors/TodayOrder'
import React from 'react'
import { RefreshControl, ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

const Index = () => {
  const { register, refreshing, onRefresh } = useScreenRefresh();
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Header/>
      <ScreenRefreshContext.Provider value={register}>
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} showsVerticalScrollIndicator={false}>
          <Banner/>
          <Revenue/>
          <Chart/>
          <OrderDetails/>
          <MyRecentListing/>
        </ScrollView>
      </ScreenRefreshContext.Provider>
    </SafeAreaView>
  )
}

export default Index

const styles = StyleSheet.create({
  container:{
    flex:1,
    backgroundColor:'#fff',
  }
})
