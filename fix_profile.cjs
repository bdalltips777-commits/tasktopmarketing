const fs = require('fs');
let content = fs.readFileSync('src/pages/Profile.tsx', 'utf8');

const targetStr = `        {/* Activity Log */}`;
const idx = content.indexOf(targetStr);
if (idx !== -1) {
  content = content.substring(0, idx) + `        {/* Activity Log */}
        <section className="bg-slate-900/60 backdrop-blur-md border border-slate-850 rounded-[2rem] p-8 shadow-xl mb-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-base font-black text-white">Recent Activity</h3>
            <Link to="/history" className="text-xs font-bold text-indigo-400 hover:text-indigo-300">View All</Link>
          </div>
          <ActivityLog />
        </section>
      </div>
    </div>
  );
}
`;
  fs.writeFileSync('src/pages/Profile.tsx', content);
  console.log('Fixed Profile.tsx');
}
