#include <stdlib.h>
// Minimum sea level needed to reach each pixel from the open northern edge.
int flood(int w,int h,short *z,short *reach){
 int head[1202],*next=malloc(w*h*sizeof(int));
 if(!next)return 1;
 for(int i=0;i<1202;i++)head[i]=-1;
 for(int i=0;i<w*h;i++)reach[i]=1202;
 for(int i=0;i<w*h;i++)if((i<w||i%w==0||i%w==w-1)&&z[i]<=1200){
  int k=z[i];reach[i]=k;next[i]=head[k];head[k]=i;
 }
 for(int k=0;k<=1200;k++)while(head[k]!=-1){
  int i=head[k];head[k]=next[i];
  int ids[]={i-w,i+w,i-1,i+1};
  for(int j=0;j<4;j++){
   int a=ids[j];
   if(a<0||a>=w*h||(j>1&&a/w!=i/w)||reach[a]!=1202||z[a]>1200)continue;
   int t=z[a]>k?z[a]:k;
   reach[a]=t;next[a]=head[t];head[t]=a;
  }
 }
 free(next);return 0;
}
