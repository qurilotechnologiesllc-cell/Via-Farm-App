import { ScreenRefreshContext, useScreenRefresh } from "@/hooks/use-screen-refresh";
import AllAroundIndia from '@/components/dashboard/AllAroundIndia/AllAroundIndia';
import CannactNow from '@/components/dashboard/connactNow/CannactNow';
import ExploreNow from '@/components/dashboard/exploreNow/ExploreNow';
import BannerGet from '@/components/dashboard/getNow/bannerGet';
import NewSeason from '@/components/dashboard/local-best/LocalBest';
import SmartPicks from '@/components/dashboard/smartPicks/SmartPicks';
import VendorsNearYou from '@/components/dashboard/vendorsNearYou/VendorsNearYou';
import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Banner from '../../components/common/BannerCard';
import Navbar from '../../components/common/navbar';
import Category from '../../components/dashboard/category/categoryCard';
import FressPopular from '../../components/dashboard/fressPopular/fressPopular';
import { moderateScale } from '../Responsive';

const Home = () => {
  const { register, refreshing, onRefresh } = useScreenRefresh();
  return (
    <View style={styles.container}>
      <Navbar autoOpenLocationModal fitContent />
      <ScreenRefreshContext.Provider value={register}>
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <Banner home />
          <Category/>
          <FressPopular/>
          <BannerGet/>
          <NewSeason/>
          <AllAroundIndia/>
          <ExploreNow/>
          <SmartPicks/>
          <CannactNow/>
          <VendorsNearYou/>
        </ScrollView>
      </ScreenRefreshContext.Provider>
    </View>
  )
}

export default Home

const styles = StyleSheet.create({
    container:{
      flex:1,
      backgroundColor:'white',
    },
    section: {
    alignItems: 'center',
    marginVertical:moderateScale(10),
  },
})
