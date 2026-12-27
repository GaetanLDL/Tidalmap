// Four closest distinct sources via multi-source Dijkstra, distances in cm.
// Input: width height, binary water mask as text, then source pixel indices.
#include <cstdio>
#include <vector>
#include <queue>
#include <tuple>
#include <array>
#include <functional>
#include <algorithm>
int main(){
 int w,h;
 if(scanf("%d%d",&w,&h)!=2||w<=0||h<=0)return 1;
 std::vector<char> sea(w*h);
 for(auto &cell:sea){if(scanf(" %c",&cell)!=1)return 2;cell=cell=='1';}
 using Item=std::tuple<int,int,int>;
 std::priority_queue<Item,std::vector<Item>,std::greater<Item>> q;
 int start,source=0;
 while(scanf("%d",&start)==1){
  if(start<0||start>=w*h||!sea[start])return 3;
  q.emplace(0,source++,start);
 }
 std::vector<std::array<int,8>> out(w*h);
 std::vector<int> count(w*h);
 while(!q.empty()){
  auto [dist,id,k]=q.top();q.pop();
  int &n=count[k];auto &row=out[k];
  if(n==4||std::find(row.begin(),row.begin()+n,id)!=row.begin()+n)continue;
  row[n]=id;row[4+n++]=dist;
  for(int dx=-1;dx<=1;dx++)for(int dy=-1;dy<=1;dy++){
   int j=k+dx+w*dy;
   if(k%w+dx<0||k%w+dx>=w||j<0||j>=w*h||!sea[j]||count[j]==4||j==k)continue;
   if(dx&&dy&&(!sea[k+dx]||!sea[k+dy*w]))continue;
   q.emplace(dist+(dx&&dy?1131:800),id,j);
  }
 }
 for(int i=0;i<w*h;i++)if(count[i]!=4)out[i].fill(-1);
 return fwrite(out.data(),sizeof(out[0]),out.size(),stdout)==out.size()?0:4;
}
