<script setup>
import BlogSideBar from './BlogSideBar/BlogSideBar.vue'
import BlogCard from './BlogCard.vue'
import { Search } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import PostData from '/posts/registered.json'

const props = defineProps({
  CollapseSidebar: {
    type: Boolean,
    default: false,
  },
})

const route = useRoute()
const posts = computed(() => PostData[route.meta.list || 'listed'] ?? [])
const isStaging = computed(() => route.meta.list === 'staging')

const togglebar = ref(false)
const toggle = () => {
  togglebar.value = !togglebar.value
}
const fontSize = () => (props.CollapseSidebar ? 2.6 : 1.3)
</script>

<template>
  <div :class="{ left_shift: !CollapseSidebar, top_shift: CollapseSidebar }" class="blog_container">
    <div class="blog_card_container">
      <div v-if="isStaging" class="staging_note bordered">
        <p>
          Hello I see you have come by this page :) <br/> <br/>
          This is for staging my posts or in general just hidden stuff for whatever reason.
          Incase I wasn't the one who sent you this link halo, if
          you were just stalking the repo lol posts are listed below cheers.
        </p>
      </div>
      <BlogCard v-for="post in posts" :PostId="post" :key="post" />
    </div>
    <BlogSideBar :CollapseSidebar="CollapseSidebar" :togglebar="togglebar"/>
  </div>
  <Search v-if="CollapseSidebar" class="search bordered" @click="toggle"/>
</template>

<style scoped>
.blog_container {
  position: fixed;
  inset: 0 0 0 0;
  font-family: 'Roboto', sans-serif;
  box-sizing: border-box;

  display: flex;
  flex-direction: row;
  font-size: v-bind(fontSize() + 'vw');
  overflow: hidden;
}

.blog_card_container {
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
}

.blog_card_container::-webkit-scrollbar {
  display: none;
}

.staging_note {
  background: #000;
  opacity: 90%;
  color: #bbb;
  margin: 5px;
  padding: 20px;
  min-height: 120px;
  font-family: 'Roboto Mono', monospace;
  box-sizing: border-box;
}

.staging_note p {
  margin: 0;
}

.search {
  position: fixed;
  z-index: 1;
  color: #eee;
  padding: 5px;
  margin: 5px;
  background-color: #000;
  border-color: rgb(104, 57, 57);
  right: 0;
}
</style>
