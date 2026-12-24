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

// Visual front. Bucketed shortest paths in millimetres of equivalent rise.
// A step costs 0.25 mm per metre. Never cross a sill below its static threshold.
// Store lag in 2 mm units, saturating smoothly on very long flat reaches.
int front(int w,int h,short *reach,unsigned char *lag){
 int n=w*h, head[50041], *next=malloc(n*sizeof(int));
 if(!next)return 1;
 for(int k=0;k<=50040;k++)head[k]=-1;
 for(int i=0;i<n;i++){
  lag[i]=0;next[i]=-2;
  if(reach[i]>1200)continue;
  if(!reach[i]||i<w||i%w==0||i%w==w-1){
   int k=reach[i]*40;
   next[i]=head[k];head[k]=i;
  }
 }
 for(int k=0;k<=50040;k++)while(head[k]!=-1){
  int i=head[k];head[k]=next[i];
  int ids[]={i-w,i+w,i-1,i+1};
  for(int j=0;j<4;j++){
   int a=ids[j];
   if(a<0||a>=n||(j>1&&a/w!=i/w)||next[a]!=-2||reach[a]>1200)continue;
   int base=reach[a]*40, delay=k+1-base;
   if(delay<0)delay=0;
   if(delay>2040)delay=2040;
   lag[a]=(delay+4)/8;
   int t=base+delay; if(t<k)t=k;
   next[a]=head[t];head[t]=a;
  }
 }
 free(next);return 0;
}
