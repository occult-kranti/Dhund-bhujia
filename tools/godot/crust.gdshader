shader_type spatial;
render_mode unshaded, cull_disabled;

uniform sampler2D crust : repeat_enable, filter_linear_mipmap;

void fragment() {
    vec4 f = texture(crust, UV);
    vec3 n = normalize(NORMAL + .88 * ((f.r-.5)*TANGENT+(f.g-.5)*BINORMAL));
    vec3 sun = normalize(vec3(-.55,.67,.92));
    float d = dot(sun, n);
    float lit = clamp(.519+.319*d+.152*max(NORMAL.z,0.)+.044*smoothstep(-.32,.14,d)+(f.b-.52)*.286,.25,1.13);
    float gloss = pow(max(.0,dot(n,normalize(sun+vec3(0.,0.,1.)))),15.)*mix(.024,.067,smoothstep(.18,.79,f.b));
    float fleck = 1.-smoothstep(.27,.49,f.a);
    float herb = 1.-smoothstep(.065,.16,f.a);
    float salt = smoothstep(.59,.96,f.a);
    vec3 gold = mix(vec3(1.16,.933,.352),vec3(1.045,.748,.157),COLOR.r);
    gold *= mix(vec3(1.),mix(vec3(.63,.38,.16),vec3(.3,.43,.2),herb),fleck);
    vec3 c = gold*vec3(1.04*lit,lit*(.43+.62*lit),lit*lit);
    c += vec3(1.,.945,.817)*gloss+vec3(.075,.12,.198)*salt;
    vec3 over = max((c-.822)/.178,vec3(.0));
    c = min(c,vec3(.822))+.178*(1.-1./(1.+over+.5*over*over));
    ALBEDO = OUTPUT_IS_SRGB ? c : pow(c,vec3(2.2));
}
