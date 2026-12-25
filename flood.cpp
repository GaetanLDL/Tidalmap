#include <cstdlib>
#include <deque>
#include <algorithm>
#include <new>

// In-place minimax flood. The complement marks queued or settled cells.
// Store only the frontier, so a 20 km mosaic needs no second full grid.
extern "C" int flood(int w,int h,short *z) try {
    constexpr int missing=1202, wall=1201;
    std::deque<int> queues[1201];
    auto neighbors=[&](int i,auto visit){
        if(i>=w) visit(i-w);
        if(i+w<w*h) visit(i+w);
        if(i%w) visit(i-1);
        if(i%w!=w-1) visit(i+1);
    };
    // Only missing data connected to the northern sea transmits water.
    auto gap=[&](int i){
        if(z[i]==missing){z[i]=0;queues[0].push_back(i);}
    };
    for(int i=0;i<w;i++) gap(i);
    while(!queues[0].empty()){
        int i=queues[0].front();queues[0].pop_front();
        neighbors(i,gap);
    }
    int level=0;
    auto visit=[&](int i){
        if(z[i]<0||z[i]>=wall)return;
        int k=std::max(level,int(z[i]));
        z[i]=~k;queues[k].push_back(i);
    };
    for(int i=0;i<w;i++) visit(i);
    for(int i=0;i<w*h;i+=w){visit(i);visit(i+w-1);}
    for(;level<=1200;level++){
        auto &q=queues[level];
        while(!q.empty()){
            int i=q.front();q.pop_front();
            neighbors(i,visit);
        }
    }
    for(int i=0;i<w*h;i++) z[i]=z[i]<0?~z[i]:1202;
    return 0;
} catch(const std::bad_alloc&){return 1;}

// Same representative sample as coarsen() in terrain.js.
// Each image stacks RGB terrain over RGB connectivity.
extern "C" void reduce_grid(int n,unsigned char *src,unsigned char *dst){
    for(int y=0;y<n;y+=2)for(int x=0;x<n;x+=2){
        int sum=0,count=0,light=0,best=1000000,pick=0;
        int pos[]={y*n+x,y*n+x+1,(y+1)*n+x,(y+1)*n+x+1};
        int out=3*(y/2*(n/2)+x/2);
        for(int p:pos){
            int z=src[3*p]*256+src[3*p+1];
            if(z==65535)continue;
            sum+=z;count++;light+=src[3*p+2];
        }
        if(count<2){dst[out]=dst[out+1]=255;continue;}
        for(int p:pos){
            int z=src[3*p]*256+src[3*p+1],diff=std::abs(z*count-sum);
            if(z!=65535&&diff<best){best=diff;pick=p;}
        }
        dst[out]=src[3*pick];dst[out+1]=src[3*pick+1];
        dst[out+2]=light/count;
        for(int i=1;i<=2;i++)dst[out+3*n*n/4+i]=src[3*(pick+n*n)+i];
    }
}
